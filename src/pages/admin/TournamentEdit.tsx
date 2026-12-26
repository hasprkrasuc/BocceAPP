import { useEffect, useMemo, useState, FormEvent } from 'react'
import { useParams, Link } from 'react-router-dom'
import { supabase } from '../../supabase'
import { GROUP_TEMPLATES, teamDisplayName, suggestGroupDistribution, stageLabel, seededPotDraw } from '../../engines/tournament'
import { jeParnoTekmovanje, nosilnaVrednost, DISCIPLINE_TEKMOVANJ, OZNAKE_DISCIPLIN } from '../../engines/tournamentPlacement'
import { vprasanjeZaPotrditev, oznakaDiscipline, type DrugoPrvenstvo } from '../../engines/spremembaDiscipline'
import { normalizirajDisciplino } from '../../engines/tournamentPlacement'
import { najvisjiRezultat } from '../../engines/rezultatTekme'
import { razporedVsakZVsakim, preveriSteviloEkip, preveriRocniZreb, krogiTekem } from '../../engines/roundRobin'
import { sklanjaj, TEKME, type Oblike } from '../../engines/sklanjanje'
import type { DisciplineType } from '../../engines/leagueDisciplines'
import { pripravljenostIzlocilnih, kljucMesta } from '../../engines/izlocilniNacrt'
import type { Tournament, TournamentRegistration, TournamentGroup, GroupTeam, GroupDistribution, UserProfile, GuestPlayer, MatchStage } from '../../types'
import { drawKnockout, insertKnockoutBracket } from '../../lib/knockoutDraw'
import { pairsFromSeededTeams, preRoundFirstRoundPairs, crossPairs, KO_STAGE_ORDER } from '../../engines/knockout'
import { computeRangLestvica } from '../../lib/rangLestvica'
import {
  rangPoIgralcu, spoliIgralcev, potrebujeRocnoNosilnoVrednost, type RangPoKategorijah,
} from '../../engines/rangNosilci'
import { birthYearOf, youthLevel } from '../../engines/doubleRegistration'
import { loadTournamentPlayers, PRIJAVA_SELECT } from '../../lib/tournamentPlayers'
import IzbijanjeTabela, {
  type IzbijanjeIzid, type PoljeIzbijanja,
} from '../../components/IzbijanjeTabela'
import { imeIzbijanja } from '../../lib/izbijanjePrijave'
import {
  sistemIzbijanja, koncniVrstniRed, jeNastopil, type KrogIzbijanja, type Nastop,
} from '../../engines/izbijanje'
import { oznakaIgralca } from '../../lib/playerNames'
import { sporociloNapake, brezUcinka } from '../../lib/napakeBaze'
import { useAuth } from '../../contexts/AuthContext'
import type { JudgeOption } from '../../components/GroupBracket'

type Tab = 'registrations' | 'draw' | 'knockout' | 'izbijanje'

/** Oblike za besedila sistema vsak z vsakim (engines/sklanjanje). */
const POTRJENI_PARI: Oblike = ['potrjen par', 'potrjena para', 'potrjeni pari', 'potrjenih parov']
const POTRJENI_TEKMOVALCI: Oblike = ['potrjen tekmovalec', 'potrjena tekmovalca', 'potrjeni tekmovalci', 'potrjenih tekmovalcev']
const PARI: Oblike = ['par', 'para', 'pari', 'parov']
const TEKMOVALCI: Oblike = ['tekmovalec', 'tekmovalca', 'tekmovalci', 'tekmovalcev']
/** Tožilnik: »pobriše 3 že vpisane izide«. */
const VPISANI_IZIDI: Oblike = ['že vpisan izid', 'že vpisana izida', 'že vpisane izide', 'že vpisanih izidov']

/** Najstarejši dovoljen letnik za mladinske serije/turnirje (letnik 2008 ali mlajši). */
const YOUTH_MIN_BIRTH_YEAR = 2008

/** Ali je kategorija mladinska (U-12/U-14/U-15/U-18, vključno z U-18 mladinke)? */
function isYouthCategory(cat: string | null | undefined): boolean {
  return youthLevel(cat) !== null || cat === 'u18_women'
}

export default function TournamentEdit() {
  const { id } = useParams<{ id: string }>()
  const { isAdmin } = useAuth()

  /**
   * Kandidati za glavnega sodnika — enak seznam kot pri izbiri sodnika tekme
   * (`MatchJudgeSelect`), da je odgovor na »kdo sme sodniti« en sam. Kdor na
   * seznamu ni, potrebuje v Uporabnikih vlogo Sodnik.
   */
  const [judges, setJudges] = useState<JudgeOption[]>([])
  useEffect(() => {
    supabase.from('users').select('id, full_name')
      .in('role', ['judge', 'admin', 'super_admin']).order('full_name')
      .then(({ data }) => setJudges((data ?? []) as JudgeOption[]))
  }, [])

  const [sodnikBusy, setSodnikBusy] = useState(false)
  /**
   * Dodelitev vodje tekmovanja. Piše se le `chief_judge_id` — UPDATE na
   * `tournaments` ima po RLS samo admin, zato je obrazec spodaj viden njemu.
   */
  async function shraniGlavnegaSodnika(userId: string) {
    setSodnikBusy(true)
    const { error } = await supabase.from('tournaments')
      .update({ chief_judge_id: userId || null }).eq('id', id)
    setSodnikBusy(false)
    if (error) { setMessage(`❌ Vodje tekmovanja ni bilo mogoče shraniti: ${error.message}`); return }
    setTournament(prev => (prev ? { ...prev, chief_judge_id: userId || null } : prev))
    setMessage(userId ? '✓ Vodja tekmovanja shranjen' : '✓ Vodja tekmovanja odstranjen')
  }

  const [disciplinaBusy, setDisciplinaBusy] = useState(false)
  /**
   * Zamenjava discipline tekmovanja.
   *
   * Disciplino je bilo doslej mogoče nastaviti samo ob ustvarjanju. Polje
   * obstaja, ker je prav ta vrzel 23. 10. 2026 zaklenila sodnika: prvenstvo
   * brez vpisane discipline je dobilo mejo rezultata balinanja in popraviti
   * je ni bilo mogoče nikjer.
   *
   * Posledice presodi `engines/spremembaDiscipline`; tu samo zberemo, česar
   * motor ne more vedeti sam. Vse troje beremo SPROTI in ne iz že naloženega
   * stanja:
   *
   *   - odigrane tekme, ker `koMatches` nosi le izločilne in bi prvenstvo,
   *     odigrano po skupinah, veljalo za »brez izidov«;
   *   - tekme nad mejo NOVE discipline, ker je meja znana šele zdaj;
   *   - druga prvenstva iste kategorije, ker o izdajah na rang lestvici
   *     odloča ključ `kategorija|disciplina` in trk ni viden s tega zaslona.
   */
  async function shraniDisciplino(vrednost: string) {
    if (!tournament) return
    const nova = (vrednost || null) as DisciplineType | null
    if (normalizirajDisciplino(tournament.discipline_type) === nova) return

    setDisciplinaBusy(true)
    try {
      const novaMeja = najvisjiRezultat(nova)
      const [{ count: odigranih, error: e1 }, { count: nadMejo, error: e2 }] = await Promise.all([
        supabase.from('matches').select('id', { count: 'exact', head: true })
          .eq('tournament_id', tournament.id).eq('status', 'completed'),
        supabase.from('matches').select('id', { count: 'exact', head: true })
          .eq('tournament_id', tournament.id)
          .or(`score_a.gt.${novaMeja},score_b.gt.${novaMeja}`),
      ])
      if (e1 ?? e2) throw (e1 ?? e2)

      // Druga prvenstva iste kategorije — samo pri prvenstvih, ker se turnirji
      // po tem ključu ne točkujejo.
      let drugaPrvenstva: DrugoPrvenstvo[] = []
      if (tournament.kind === 'championship') {
        const { data: drugi, error: e3 } = await supabase.from('tournaments')
          .select('id, name, date, discipline_type')
          .eq('kind', 'championship').eq('category', tournament.category).neq('id', tournament.id)
        if (e3) throw e3
        const ids = (drugi ?? []).map(t => t.id)
        if (ids.length > 0) {
          const [{ data: uvr, error: e4 }, { data: odi, error: e5 }] = await Promise.all([
            supabase.from('tournament_registrations').select('tournament_id')
              .in('tournament_id', ids).not('final_rank', 'is', null),
            supabase.from('matches').select('tournament_id')
              .in('tournament_id', ids).eq('status', 'completed'),
          ])
          if (e4 ?? e5) throw (e4 ?? e5)
          const steviloUvrstitev = new Map<string, number>()
          for (const r of (uvr ?? []) as { tournament_id: string }[]) {
            steviloUvrstitev.set(r.tournament_id, (steviloUvrstitev.get(r.tournament_id) ?? 0) + 1)
          }
          const odigrane = new Set((odi ?? []).map(m => (m as { tournament_id: string }).tournament_id))
          drugaPrvenstva = (drugi ?? []).map(t => ({
            ime: t.name as string,
            disciplina: t.discipline_type as string | null,
            datum: t.date as string,
            stUvrstitev: steviloUvrstitev.get(t.id as string) ?? 0,
            imaIzide: (steviloUvrstitev.get(t.id as string) ?? 0) > 0 || odigrane.has(t.id as string),
          }))
        }
      }

      const potrjene = registrations.filter(r => r.status === 'confirmed')
      const vprasanje = vprasanjeZaPotrditev({
        format: tournament.format,
        disciplina: tournament.discipline_type,
        kind: tournament.kind,
        kategorija: tournament.category,
        datum: tournament.date,
        stPrijav: potrjene.length,
        stPrijavSPartnerjem: potrjene.filter(
          r => r.player2_id || r.player2_guest_id || r.player2_name).length,
        imaSkupine: groups.length > 0,
        imaIzide: (odigranih ?? 0) > 0
          || izbijanje.length > 0
          || registrations.some(r => r.final_rank != null),
        stUvrstitev: registrations.filter(r => r.final_rank != null).length,
      }, nova, {
        stTekemNadNovoMejo: nadMejo ?? 0,
        drugaPrvenstva,
      })
      if (vprasanje && !window.confirm(vprasanje)) return

      // `.select()` ni okras: UPDATE, ki ga zavrne RLS, ne vrne napake, ampak
      // NIČ VRSTIC. Brez tega bi neadmin videl »✓« in neshranjeno vrednost.
      const { data: posodobljeno, error } = await supabase.from('tournaments')
        .update({ discipline_type: nova }).eq('id', id).select('id')
      if (error) throw error
      if (!posodobljeno || posodobljeno.length === 0) {
        setMessage('❌ Discipline ni bilo mogoče shraniti — za to je potrebna pravica administratorja.')
        return
      }
      setTournament(prev => (prev ? { ...prev, discipline_type: nova } : prev))
      setMessage(`✓ Disciplina: ${oznakaDiscipline(nova)}`)
    } catch (e) {
      setMessage(`❌ Discipline ni bilo mogoče shraniti: ${(e as Error).message}`)
    } finally {
      setDisciplinaBusy(false)
    }
  }

  const [tournament, setTournament] = useState<Tournament | null>(null)
  const [registrations, setRegistrations] = useState<TournamentRegistration[]>([])
  const [groups, setGroups] = useState<TournamentGroup[]>([])
  const [groupTeams, setGroupTeams] = useState<(GroupTeam & { registration?: TournamentRegistration })[]>([])
  const [tab, setTab] = useState<Tab>('registrations')
  const [izbijanje, setIzbijanje] = useState<IzbijanjeIzid[]>([])
  const [izbijanjeBusy, setIzbijanjeBusy] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [drawLoading, setDrawLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  // Manual registration form
  const [showAddForm, setShowAddForm] = useState(false)
  const [players, setPlayers] = useState<UserProfile[]>([])
  // Ponovno uporabni tuji/neregistrirani igralci (guest_players) — izbirljivi na turnirjih.
  const [guestPlayers, setGuestPlayers] = useState<GuestPlayer[]>([])
  // guestN = "Neregistriran / tuji": izbereš obstoječega gosta (guestNId) ali ustvariš
  // novega (guestNId === '__new__' + guestNNewName).
  const [addForm, setAddForm] = useState({
    player1: '', player2: '',
    guest1: false, guest2: false,
    guest1Id: '', guest2Id: '',
    guest1NewName: '', guest2NewName: '',
  })
  const [addLoading, setAddLoading] = useState(false)

  // Edit registration
  const [editingRegId, setEditingRegId] = useState<string | null>(null)
  const [editForm, setEditForm] = useState({ player1: '', player2: '' })
  const [editLoading, setEditLoading] = useState(false)

  // Manual group count override
  const [manualGroups, setManualGroups] = useState<number | ''>('')

  // Žreb skupin: naključni ali nosilni po rang lestvici (bobni). Privzeto nosilni
  // pri državnih prvenstvih, naključni pri navadnih turnirjih.
  const [drawMethod, setDrawMethod] = useState<'random' | 'seeded'>('random')
  // Rang lestvica po kategorijah (naloži se enkrat); null = še ni naloženo.
  const [rangLestvica, setRangLestvica] = useState<RangPoKategorijah | null>(null)
  const [rangLoading, setRangLoading] = useState(false)
  // Rang točke po igralcu (playerId → rang) za nosilni žreb; null = še ni naloženo.
  // IZPELJANO iz lestvice in prijav, ne shranjeno: pri Mix prvenstvu točke
  // izbere spol igralca (engines/rangNosilci), zato mora vrednost slediti
  // prijavam — nova potrjena prijava po prvem obisku zavihka sicer ne bi
  // dobila točk in bi tiho obstala z nosilno vrednostjo 0.
  const rangByPlayer = useMemo(
    () => rangLestvica
      ? rangPoIgralcu(tournament?.category, rangLestvica, spoliIgralcev(registrations))
      : null,
    [rangLestvica, tournament?.category, registrations])

  // Swap teams between groups
  const [swapSourceId, setSwapSourceId] = useState<string | null>(null)

  // Izločilni del: način sestave parov + napredovalci + ročni pari
  type KoQualifier = { teamId: string; label: string; groupNumber: number; position: 1 | 2 }
  const [koMethod, setKoMethod] = useState<'auto' | 'draw' | 'manual'>('auto')
  // Ali se igra tekma za 3. mesto (privzeto da).
  const [koThirdPlace, setKoThirdPlace] = useState(true)
  const [koQualifiers, setKoQualifiers] = useState<KoQualifier[]>([])
  const [koPairs, setKoPairs] = useState<Array<[string, string]>>([])
  // Trenutne izločilne tekme (za ponovni žreb kasnejših krogov)
  type KoMatchRow = { id: string; stage: MatchStage; match_number: number; team_a_id: string | null; team_b_id: string | null; winner_id: string | null; status: string; is_bye: boolean }
  const [koMatches, setKoMatches] = useState<KoMatchRow[]>([])
  // Vsak z vsakim: tekme edine skupine (za prikaz razporeda in opozorilo pred ponovnim žrebom).
  type RrMatchRow = { id: string; match_number: number; team_a_id: string | null; team_b_id: string | null; score_a: number | null; score_b: number | null; is_bye: boolean }
  const [rrMatches, setRrMatches] = useState<RrMatchRow[]>([])
  // Vsak z vsakim: žreb naključno v aplikaciji ali ročni vnos številk iz žreba z listki.
  const [rrNacin, setRrNacin] = useState<'nakljucno' | 'rocno'>('nakljucno')
  // Ročni vnos: id prijave → izžrebana številka (prazno = še ni vpisana).
  const [rrStevilke, setRrStevilke] = useState<Record<string, string>>({})
  // Način + ročni pari na krog (za ponovni žreb)
  const [koRoundMethod, setKoRoundMethod] = useState<Record<string, 'auto' | 'draw' | 'manual'>>({})
  const [koRoundPairs, setKoRoundPairs] = useState<Record<string, Array<[string, string]>>>({})
  // Konfiguracija z dodatnim predkolom: način + ročni razpored po tekmah naslednjega
  // kroga (vsak slot = 1 direktna ekipa proti predtekmi dveh dodatnih).
  type KoPreSlot = { direct: string; extraA: string; extraB: string }
  const [koExtraMethod, setKoExtraMethod] = useState<'auto' | 'manual'>('auto')
  const [koPreSlots, setKoPreSlots] = useState<KoPreSlot[]>([])
  // Ali je za to konfiguracijo mogoča ročna razporeditev (vsaka tekna naslednjega
  // kroga = natanko 1 direktna + 1 predtekma; velja za standardna števila skupin).
  const [koPreEditable, setKoPreEditable] = useState(false)
  // Izbrani ekipni "slot" za zamenjavo parov v prvem izločilnem krogu (klik–klik).
  const [koSwapSource, setKoSwapSource] = useState<{ matchId: string; slot: 'a' | 'b' } | null>(null)

  useEffect(() => { load() }, [id])

  // Ob odprtju zavihka Izločilni del naloži napredovalce (za ročne/žrebne pare).
  useEffect(() => {
    if (tab === 'knockout' && groups.length > 0) loadKoQualifiers()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, groups.length])

  // Državna prvenstva privzeto uporabijo nosilni žreb po rang lestvici.
  useEffect(() => {
    if (tournament?.kind === 'championship') setDrawMethod('seeded')
  }, [tournament?.kind])

  // Ob prehodu na nosilni žreb naloži rang lestvico (enkrat).
  useEffect(() => {
    // Vsak z vsakim nosilcev nima — žreb le razdeli številke, igra se vsak z vsakim.
    if (tab === 'draw' && tournament?.format !== 'round_robin'
      && drawMethod === 'seeded' && rangByPlayer === null && !rangLoading) ensureRang()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, drawMethod])

  /** Naloži rang lestvico; točke igralcev tega turnirja izpelje `rangByPlayer`. */
  async function ensureRang() {
    setRangLoading(true)
    try {
      setRangLestvica((await computeRangLestvica({ sveze: true })).byCategory)
    } catch (e) {
      // Brez lestvice ne nadaljujemo z ničlami: žreb bi bil videti nosilen,
      // bil pa bi naključen. Gumb za žreb jo poskusi naložiti znova.
      setMessage(`❌ Rang lestvice ni bilo mogoče naložiti: ${(e as Error).message}`)
    }
    setRangLoading(false)
  }

  /** Nosilna vrednost ekipe: ročni seed_points, sicer vsota rang točk igralcev.
   *  `needsManual` = registriranih rang točk ni (tuji/neuvrščeni) in ni ročne vrednosti. */
  function teamSeed(r: TournamentRegistration): { value: number; manual: boolean; needsManual: boolean } {
    if (r.seed_points != null) return { value: r.seed_points, manual: true, needsManual: false }
    const rp = rangByPlayer ?? {}
    const p1 = r.player1_id ? (rp[r.player1_id] ?? 0) : 0
    const p2 = r.player2_id ? (rp[r.player2_id] ?? 0) : 0
    // Ročna vrednost je potrebna, če kateri igralec nima rang točk (gost/tuji,
    // registriran brez točk, pri Mix tudi brez vpisanega spola).
    const jePar = jeParnoTekmovanje(tournament?.format, tournament?.discipline_type)
    const needsManual = potrebujeRocnoNosilnoVrednost(r, rp, jePar)
    return { value: nosilnaVrednost(p1, p2, jePar), manual: false, needsManual }
  }

  /** Shrani (ali počisti) ročno nosilno vrednost ekipe. Prazno → NULL (nazaj na izračun). */
  async function saveSeedPoints(regId: string, raw: string) {
    const trimmed = raw.trim()
    const value = trimmed === '' ? null : Number(trimmed)
    if (value !== null && !Number.isFinite(value)) { setMessage('❌ Nosilna vrednost mora biti število'); return }
    const { error } = await supabase.from('tournament_registrations').update({ seed_points: value }).eq('id', regId)
    if (error) { setMessage(`❌ Napaka: ${error.message}`); return }
    setRegistrations(prev => prev.map(r => (r.id === regId ? { ...r, seed_points: value } : r)))
  }

  async function load() {
    try {
      const { data: groupIds } = await supabase.from('tournament_groups').select('id').eq('tournament_id', id)
      const ids = groupIds?.map(x => x.id) ?? []

      const [
        { data: t, error: tErr },
        { data: r, error: rErr },
        { data: g, error: gErr },
        { data: gt, error: gtErr },
        { data: km, error: kmErr },
      ] = await Promise.all([
        supabase.from('tournaments').select('*').eq('id', id).single(),
        supabase.from('tournament_registrations')
          .select(PRIJAVA_SELECT)
          .eq('tournament_id', id).order('registered_at'),
        supabase.from('tournament_groups').select('*').eq('tournament_id', id).order('group_number'),
        ids.length > 0
          ? supabase.from('group_teams').select(`*, registration:tournament_registrations(${PRIJAVA_SELECT})`).in('group_id', ids)
          : Promise.resolve({ data: [], error: null }),
        supabase.from('matches')
          .select('id, stage, match_number, team_a_id, team_b_id, winner_id, status, is_bye')
          .eq('tournament_id', id).neq('stage', 'group'),
      ])
      // Preverimo napako VSAKE poizvedbe, ne le prve. Rezultati se berejo kot
      // `(r ?? [])`, zato se zavrnjena poizvedba sicer pokaže kot prazen
      // seznam brez sporočila — kar je od 29. 7. do 4. 8. 2026 skrivalo, da
      // prijav na turnir sploh ni bilo mogoče prebrati (403 na users).
      const napaka = tErr ?? rErr ?? gErr ?? gtErr ?? kmErr
      if (napaka) throw napaka
      setTournament(t as Tournament)
      setRegistrations((r ?? []) as TournamentRegistration[])
      setGroups((g ?? []) as TournamentGroup[])
      setGroupTeams((gt ?? []) as (GroupTeam & { registration?: TournamentRegistration })[])
      setKoMatches((km ?? []) as KoMatchRow[])

      // Vsak z vsakim: vse tekme so v skupini — izločilnih ni.
      if ((t as Tournament).format === 'round_robin') {
        const { data: rr, error: rrErr } = await supabase.from('matches')
          .select('id, match_number, team_a_id, team_b_id, score_a, score_b, is_bye')
          .eq('tournament_id', id).eq('stage', 'group').order('match_number')
        if (rrErr) throw rrErr
        setRrMatches((rr ?? []) as RrMatchRow[])
      }

      // Izidi izbijanja: svoja tabela, pri drugih sistemih prazna.
      const { data: iz, error: izErr } = await supabase
        .from('izbijanje_izidi')
        .select('registration_id, krog, zadetki, dodatno, tournament_registrations!inner(tournament_id)')
        .eq('tournament_registrations.tournament_id', id)
      if (izErr) throw izErr
      setIzbijanje((iz ?? []) as unknown as IzbijanjeIzid[])
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  /**
   * Vpis izida ene serije ali dodatnega izbijanja.
   *
   * Prazno polje pri REDNEM izidu pomeni »ni nastopil« in vrstico pobriše — 0
   * je veljaven izid in ne sme pomeniti odsotnosti. Prazno polje pri DODATNEM
   * izbijanju samo počisti ta stolpec; redni izid ostane.
   */
  async function shraniIzbijanje(
    regId: string, krog: KrogIzbijanja, vrednost: number | null,
    polje: PoljeIzbijanja = 'zadetki',
  ) {
    setIzbijanjeBusy(regId); setMessage('')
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
      setMessage(`❌ Izida ni bilo mogoče shraniti: ${(e as Error).message}`)
    } finally {
      setIzbijanjeBusy(null)
    }
  }

  /**
   * Zapiše končni vrstni red v `tournament_registrations.final_rank`.
   *
   * Od tam ga bere rang lestvica (src/lib/rangLestvica.ts) — izbijanje nima
   * izločilne mreže, iz katere bi se uvrstitev dala izpeljati, zato mora biti
   * tu zapisana izrecno.
   */
  async function zapisiVrstniRedIzbijanja() {
    const potrjene = registrations.filter(r => r.status === 'confirmed')
    const sistem = sistemIzbijanja(Math.max(potrjene.length, 1))
    const izidPo = new Map(izbijanje.map(i => [`${i.registration_id}|${i.krog}`, i.zadetki]))
    const diPo = new Map(
      izbijanje.filter(i => i.dodatno !== null && i.dodatno !== undefined)
               .map(i => [`${i.registration_id}|${i.krog}`, i.dodatno as number]))
    const nastopi: Nastop[] = potrjene.map((r, i) => ({
      id: r.id,
      stZreba: r.draw_number ?? i + 1,
      izidi: Object.fromEntries(
        sistem.krogi.map(k => [k, izidPo.get(`${r.id}|${k}`) ?? null])
                    .filter(([, v]) => v !== null)) as Nastop['izidi'],
      dodatno: Object.fromEntries(
        sistem.krogi.map(k => [k, diPo.get(`${r.id}|${k}`) ?? null])
                    .filter(([, v]) => v !== null)) as Nastop['dodatno'],
    }))
    const red = koncniVrstniRed(nastopi, sistem)
    const brezIzida = red.filter(u => u.zadnjiKrog === null).length
    if (!window.confirm(
      `Zapišem končni vrstni red za ${red.length} tekmovalcev?` +
      (brezIzida > 0 ? `\n\n${brezIzida} jih nima nobenega izida — zasedejo zadnja mesta.` : '') +
      '\n\nOd tod se točke prenesejo na rang lestvico.')) return

    setMessage('')
    try {
      for (const u of red) {
        const { error } = await supabase.from('tournament_registrations')
          .update({ final_rank: u.mesto }).eq('id', u.id)
        if (error) throw error
      }
      setMessage(`✓ Končni vrstni red zapisan (${red.length} tekmovalcev)`)
      await load()
    } catch (e) {
      setMessage(`❌ Vrstnega reda ni bilo mogoče zapisati: ${(e as Error).message}`)
    }
  }

  async function confirmRegistration(regId: string) {
    setMessage('')
    const { error: err } = await supabase
      .from('tournament_registrations')
      .update({ status: 'confirmed' })
      .eq('id', regId)
    if (err) { setMessage(`❌ Napaka: ${err.message}`); return }
    setMessage('✓ Prijava potrjena')
    await load()
  }

  async function rejectRegistration(regId: string) {
    setMessage('')
    // Tudi tu `select`: RLS zavrne urejanje brez napake, le brez vrstic.
    const { data, error: err } = await supabase
      .from('tournament_registrations')
      .update({ status: 'rejected' })
      .eq('id', regId)
      .select('id')
    if (err) { setMessage(sporociloNapake(err, 'Prijave', 'urejanje')); return }
    if (!data || data.length === 0) { setMessage(brezUcinka('Prijave', 'urejanje')); return }
    setMessage('✓ Prijava zavrnjena')
    await load()
  }

  async function deleteRegistration(regId: string) {
    // Trajni izbris (napačna prijava). group_teams se počisti prek ON DELETE
    // CASCADE — matches.team_a_id/team_b_id pa kažeta na group_teams BREZ
    // ON DELETE, zato izbris prijave igralca, ki je že vžreban, pade na 23503.
    // Baza to zavrne v angleščini, zato napako prevedemo v uporaben napotek.
    if (!window.confirm('Trajno izbrišem to prijavo? Tega ni mogoče razveljaviti.')) return
    setMessage('')
    // `select` je nujen: kadar brisanje zavrne RLS, napake ni, vrne se nič vrstic.
    const { data, error: err } = await supabase
      .from('tournament_registrations')
      .delete()
      .eq('id', regId)
      .select('id')
    if (err) {
      setMessage(sporociloNapake(err, 'Prijave', 'brisanje',
        'igralec je že razporejen v žrebano skupino ali na tekmo. Najprej razveljavi žreb, nato izbriši prijavo.'))
      return
    }
    if (!data || data.length === 0) { setMessage(brezUcinka('Prijave', 'brisanje')); return }
    setMessage('✓ Prijava izbrisana')
    if (editingRegId === regId) setEditingRegId(null)
    await load()
  }

  async function loadGuestPlayers() {
    const { data } = await supabase.from('guest_players').select('*').order('full_name')
    setGuestPlayers((data ?? []) as GuestPlayer[])
  }

  async function loadPlayers() {
    loadGuestPlayers()
    if (players.length > 0) return
    // Vsi z vlogo 'player' + člani ligaških postav z drugo vlogo (sodniki/admini,
    // ki tudi igrajo) — sicer bi manjkali na seznamu.
    // Napake ne pogoltnemo: prazen ali krnjen seznam igralcev je videti kot
    // "tega igralca ni", ne kot okvara.
    let all
    try {
      all = await loadTournamentPlayers()
    } catch (e) {
      setError(`Seznama igralcev ni bilo mogoče naložiti: ${(e as Error).message}`)
      return
    }
    // Mladinske serije/turnirji: pokaži le igralce letnika 2008 ali mlajše.
    // Igralci brez znane letnice se izpustijo, ker starosti ni mogoče preveriti.
    // birth_year je izpeljan v bazi iz date_of_birth (ISO ali pikčasti BZS zapis).
    if (isYouthCategory(tournament?.category)) {
      setPlayers(all.filter(p => p.birth_year != null && p.birth_year >= YOUTH_MIN_BIRTH_YEAR))
    } else {
      setPlayers(all)
    }
  }

  function startEdit(reg: TournamentRegistration) {
    setEditingRegId(reg.id)
    setEditForm({ player1: reg.player1_id ?? '', player2: reg.player2_id ?? '' })
    loadPlayers()
  }

  async function handleEditRegistration() {
    if (!editingRegId) return
    if (!editForm.player1) { setMessage('❌ Igralec 1 mora biti izbran'); return }
    // Prazna izbira je namenjena ČIŠČENJU partnerja na posamični disciplini.
    // Pri parni bi bila tiho brisanje polovice ekipe: ime ekipe bi se skrčilo
    // na enega, uvrstitvene točke bi dobil samo on, nosilna vrednost pa bi
    // padla. Ročno dodajanje ima isto varovalo (`isPair && !guestSlotFilled`).
    if (isPair && !editForm.player2) { setMessage('❌ Izberi igralca 2'); return }
    if (editForm.player1 === editForm.player2) { setMessage('❌ Igralca morata biti različna'); return }
    // Mesto partnerja TUJE prijave šteje za zasedeno samo pri parni disciplini
    // — enako kot `myReg` na javni strani. Sicer igralke, ki je obstala kot
    // partnerica stare parne prijave in se je na posamično tekmovanje prijavila
    // sama, ne bi bilo mogoče niti urediti niti ročno dodati.
    const izbrani = [editForm.player1, editForm.player2].filter(Boolean)
    const zaseden = (r: TournamentRegistration, id: string) =>
      r.player1_id === id || (isPair && r.player2_id === id)
    const conflict = registrations.find(r =>
      r.id !== editingRegId && izbrani.some(id => zaseden(r, id))
    )
    if (conflict) { setMessage('❌ Eden od igralcev je že prijavljen v drugi ekipi'); return }
    setEditLoading(true)
    setMessage('')
    const { error: err } = await supabase
      .from('tournament_registrations')
      // Prazna izbira pomeni »brez partnerja« in mora biti NULL. Prazen niz je
      // doslej potoval naravnost v stolpec `uuid`, kjer ga je Postgres zavrnil
      // z 22P02 — zato urejanja posamične prijave sploh ni bilo mogoče
      // shraniti (23. 10. 2026: 84 potrjenih prijav v tem položaju).
      .update({ player1_id: editForm.player1, player2_id: editForm.player2 || null })
      .eq('id', editingRegId)
    setEditLoading(false)
    if (err) { setMessage(`❌ Napaka: ${err.message}`); return }
    setMessage('✓ Prijava posodobljena')
    setEditingRegId(null)
    await load()
  }

  /** Razreši gost-slot v guest_players ID: obstoječi izbrani ali na novo ustvarjen. */
  async function resolveGuest(existingId: string, newName: string):
    Promise<{ id: string; name: string } | { error: string }> {
    if (existingId && existingId !== '__new__') {
      const gp = guestPlayers.find(g => g.id === existingId)
      return { id: existingId, name: gp?.full_name ?? '' }
    }
    const name = newName.trim()
    if (!name) return { error: 'Izberi ali vpiši tujega igralca' }
    const { data, error } = await supabase
      .from('guest_players').insert({ full_name: name }).select('id, full_name').single()
    if (error || !data) return { error: error?.message ?? 'Napaka pri ustvarjanju gosta' }
    return { id: (data as GuestPlayer).id, name: (data as GuestPlayer).full_name }
  }

  function guestSlotFilled(isGuest: boolean, guestId: string, newName: string, playerId: string): boolean {
    if (isGuest) return (!!guestId && guestId !== '__new__') || !!newName.trim()
    return !!playerId
  }

  async function handleManualRegister(e: FormEvent) {
    e.preventDefault()
    const isPair = jeParnoTekmovanje(tournament?.format, tournament?.discipline_type)

    // Validacija vnosa (pred morebitnim ustvarjanjem gosta).
    if (!guestSlotFilled(addForm.guest1, addForm.guest1Id, addForm.guest1NewName, addForm.player1)) {
      setMessage('❌ Izberi ali vpiši igralca 1'); return
    }
    if (isPair && !guestSlotFilled(addForm.guest2, addForm.guest2Id, addForm.guest2NewName, addForm.player2)) {
      setMessage('❌ Izberi ali vpiši igralca 2'); return
    }
    if (isPair && !addForm.guest1 && !addForm.guest2 && addForm.player1 === addForm.player2) {
      setMessage('❌ Igralca morata biti različna'); return
    }

    setAddLoading(true)
    setMessage('')

    // Razreši/ustvari gosta ali uporabi registriranega igralca.
    let p1Id: string | null = null, p1GuestId: string | null = null, p1Name: string | null = null
    if (addForm.guest1) {
      const g = await resolveGuest(addForm.guest1Id, addForm.guest1NewName)
      if ('error' in g) { setAddLoading(false); setMessage(`❌ ${g.error}`); return }
      p1GuestId = g.id; p1Name = g.name
    } else { p1Id = addForm.player1 }

    let p2Id: string | null = null, p2GuestId: string | null = null, p2Name: string | null = null
    if (isPair) {
      if (addForm.guest2) {
        const g = await resolveGuest(addForm.guest2Id, addForm.guest2NewName)
        if ('error' in g) { setAddLoading(false); setMessage(`❌ ${g.error}`); return }
        p2GuestId = g.id; p2Name = g.name
      } else { p2Id = addForm.player2 }
    }

    // Preveri dvojno prijavo le za registrirane igralce (gostov ni v drugih prijavah).
    const ids = [p1Id, p2Id].filter(Boolean) as string[]
    const alreadyRegistered = ids.length > 0 && registrations.find(r =>
      (r.player1_id != null && ids.includes(r.player1_id)) ||
      (r.player2_id != null && ids.includes(r.player2_id))
    )
    if (alreadyRegistered) { setAddLoading(false); setMessage('❌ Eden od igralcev je že prijavljen'); return }

    const { error: err } = await supabase.from('tournament_registrations').insert({
      tournament_id: id,
      player1_id: p1Id, player1_guest_id: p1GuestId, player1_name: p1Name,
      player2_id: p2Id, player2_guest_id: p2GuestId, player2_name: p2Name,
      status: 'confirmed',
    })
    setAddLoading(false)
    if (err) { setMessage(`❌ Napaka: ${err.message}`); return }
    setMessage('✓ Ekipa dodana in potrjena')
    setAddForm({ player1: '', player2: '', guest1: false, guest2: false, guest1Id: '', guest2Id: '', guest1NewName: '', guest2NewName: '' })
    setShowAddForm(false)
    loadGuestPlayers()
    await load()
  }

  async function handleSwap(targetId: string) {
    if (!swapSourceId) { setSwapSourceId(targetId); return }
    if (swapSourceId === targetId) { setSwapSourceId(null); return }

    const src = groupTeams.find(gt => gt.id === swapSourceId)
    const tgt = groupTeams.find(gt => gt.id === targetId)
    if (!src || !tgt) { setSwapSourceId(null); return }

    // Swap registration_ids — group_team IDs stay the same so matches are unaffected
    const [{ error: e1 }, { error: e2 }] = await Promise.all([
      supabase.from('group_teams').update({ registration_id: tgt.registration_id }).eq('id', swapSourceId),
      supabase.from('group_teams').update({ registration_id: src.registration_id }).eq('id', targetId),
    ])
    setSwapSourceId(null)
    if (e1 || e2) { setMessage('❌ Napaka pri zamenjavi'); return }
    setMessage('✓ Ekipi zamenjani')
    await load()
  }

  async function handleDraw() {
    const confirmed = registrations.filter(r => r.status === 'confirmed')
    if (confirmed.length === 0) { setMessage('Ni potrjenih prijav za žreb'); return }

    setDrawLoading(true)
    setMessage('')

    try {
      const dist = suggestGroupDistribution(confirmed.length, manualGroups || undefined)

      if (!dist.isValid) {
        setMessage(`❌ ${confirmed.length} parov ne sede v ${dist.totalGroups} skupin — vsaka skupina mora imeti 3–5 ekip (za ${dist.totalGroups} skupin: ${3 * dist.totalGroups}–${5 * dist.totalGroups} parov). Spremeni število skupin.`)
        setDrawLoading(false)
        return
      }

      // Build ordered list of group sizes: first 5s, then 4s, then 3s
      const groupSizes: (3 | 4 | 5)[] = [
        ...Array(dist.groups5).fill(5),
        ...Array(dist.groups4).fill(4),
        ...Array(dist.groups3).fill(3),
      ]

      // Naključna permutacija indeksov [0..n-1] (Fisher-Yates).
      const shuffleIdx = (n: number) => {
        const a = Array.from({ length: n }, (_, i) => i)
        for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]] }
        return a
      }

      // Sestavi razporeditev ekip po skupinah — naključno ali nosilno po bobnih.
      const byId = new Map(confirmed.map(r => [r.id, r]))
      let assignments: Array<{ size: 3 | 4 | 5; teams: TournamentRegistration[] }>
      if (drawMethod === 'seeded') {
        // Če rang še ni naložen, ga naloži zdaj (npr. hiter klik pred učinkom).
        let rp = rangByPlayer
        if (rp === null) {
          const lestvica = (await computeRangLestvica({ sveze: true })).byCategory
          setRangLestvica(lestvica)
          rp = rangPoIgralcu(tournament?.category, lestvica, spoliIgralcev(registrations))
        }
        // Isto pravilo kot `teamSeed` — seštevek je bil prej zapisan dvakrat in
        // nobeden ni vprašal discipline.
        const jePar = jeParnoTekmovanje(tournament?.format, tournament?.discipline_type)
        const teams = confirmed.map(r => ({ id: r.id, seed: r.seed_points != null ? r.seed_points
          : nosilnaVrednost(
              r.player1_id ? rp![r.player1_id] ?? 0 : 0,
              r.player2_id ? rp![r.player2_id] ?? 0 : 0,
              jePar) }))
        const drawn = seededPotDraw(teams, groupSizes, shuffleIdx)
        assignments = groupSizes.map((size, gi) => ({ size, teams: drawn[gi].map(rid => byId.get(rid)!) }))
      } else {
        const order = shuffleIdx(confirmed.length)
        const shuffled = order.map(i => confirmed[i])
        let teamIdx = 0
        assignments = []
        for (const size of groupSizes) { assignments.push({ size, teams: shuffled.slice(teamIdx, teamIdx + size) }); teamIdx += size }
      }

      await supabase.from('tournament_groups').delete().eq('tournament_id', id)

      // Batch insert groups with group_size
      const { data: createdGroups, error: groupErr } = await supabase
        .from('tournament_groups')
        .insert(assignments.map((a, g) => ({
          tournament_id: id,
          group_number: g + 1,
          status: 'pending',
          group_size: a.size,
        })))
        .select()
      if (groupErr) throw groupErr

      // Batch insert group_teams
      const allGroupTeams = createdGroups.flatMap((group, g) =>
        assignments[g].teams.map((reg, s) => ({
          group_id: group.id,
          registration_id: reg.id,
          seed: s + 1,
        }))
      )
      const { data: insertedTeams, error: teamsErr } = await supabase
        .from('group_teams').insert(allGroupTeams).select('id, group_id, seed')
      if (teamsErr) throw teamsErr

      // Build per-group seed → team lookup
      type InsertedTeam = { id: string; group_id: string; seed: number }
      const teamsByGroup: Record<string, Record<number, InsertedTeam>> = {}
      for (const t of insertedTeams as InsertedTeam[]) {
        if (!teamsByGroup[t.group_id]) teamsByGroup[t.group_id] = {}
        teamsByGroup[t.group_id][t.seed - 1] = t
      }

      // Batch insert matches using per-group template
      const allMatches = createdGroups.flatMap((group, g) => {
        const size = assignments[g].size
        const template = GROUP_TEMPLATES[size]
        const teamBySeed = teamsByGroup[group.id] ?? {}
        return template.map(tpl => {
          const resolveTeam = (dep: typeof tpl.teamA): InsertedTeam | null => {
            if (dep === 'BYE' || !('seed' in dep)) return null
            return teamBySeed[dep.seed] ?? null
          }
          const teamA = resolveTeam(tpl.teamA)
          const teamB = resolveTeam(tpl.teamB)
          const isBye = tpl.teamB === 'BYE'
          return {
            tournament_id: id,
            group_id: group.id,
            stage: 'group',
            match_type: isBye ? 'bye' : tpl.type,
            match_number: tpl.num,
            team_a_id: teamA?.id ?? null,
            team_b_id: teamB?.id ?? null,
            score_a: isBye ? 6 : null,
            score_b: isBye ? 0 : null,
            winner_id: isBye && teamA ? teamA.id : null,
            is_bye: isBye,
            status: isBye ? 'completed' : 'pending',
          }
        })
      })

      const { error: matchErr } = await supabase.from('matches').insert(allMatches)
      if (matchErr) throw matchErr

      const parts = [
        dist.groups5 > 0 ? `${dist.groups5}×5` : '',
        dist.groups4 > 0 ? `${dist.groups4}×4` : '',
        dist.groups3 > 0 ? `${dist.groups3}×3` : '',
      ].filter(Boolean).join(' + ')

      setMessage(`✓ ${drawMethod === 'seeded' ? 'Nosilni žreb' : 'Žreb'} opravljen: ${dist.totalGroups} skupin (${parts})`)
      load()
    } catch (err) {
      setMessage('Napaka pri žrebu: ' + (err as Error).message)
    }
    setDrawLoading(false)
  }

  /**
   * Žreb za sistem vsak z vsakim: vse potrjene ekipe (3–5) v eno skupino,
   * žrebane številke 1..N, tekme po Bergerjevem razporedu (engines/roundRobin).
   * Izidi se vpisujejo na javni strani, končni vrstni red se po zadnji tekmi
   * zapiše sam (lib/samodejniVrstniRed).
   *
   * @param rocno številke iz žreba z listki (id prijave → številka). Brez
   *   njih aplikacija številke dodeli naključno. Ročni vnos je potreben, ker
   *   se na prvenstvih žreba na kraju samem — razpored v aplikaciji mora
   *   ustrezati izžrebanim številkam, sicer bi pari igrali drugače, kot kaže
   *   aplikacija.
   */
  async function handleDrawVsakZVsakim(rocno?: Record<string, number | null>) {
    const potrjene = registrations.filter(r => r.status === 'confirmed')
    const napaka = preveriSteviloEkip(potrjene.length)
    if (napaka) { setMessage(`❌ ${napaka}`); return }
    // Ročne številke preveri motor, PREDEN se kar koli pobriše.
    if (rocno) {
      const napakaVnosa = preveriRocniZreb(potrjene.map(r => rocno[r.id] ?? null))
      if (napakaVnosa) { setMessage(`❌ ${napakaVnosa}`); return }
    }

    setDrawLoading(true)
    setMessage('')
    try {
      // Ali žreb že obstaja, preberemo SVEŽE iz baze, ne iz stanja zaslona. Po
      // delni napaki prejšnjega žreba ali če je žreb medtem opravil kdo drug
      // (admin in glavni sodnik imata isti zaslon) bi zastarelo stanje
      // ustvarilo drugo skupino poleg obstoječe: ekipe bi bile na lestvici
      // dvakrat in prvenstvo se nikoli ne bi samo zaključilo.
      const [
        { data: obstojece, error: oErr },
        { count: vpisanih, error: vErr },
        { count: uvrscenih, error: uErr },
      ] = await Promise.all([
        supabase.from('tournament_groups').select('id').eq('tournament_id', id),
        supabase.from('matches').select('id', { count: 'exact', head: true })
          .eq('tournament_id', id).not('score_a', 'is', null),
        supabase.from('tournament_registrations').select('id', { count: 'exact', head: true })
          .eq('tournament_id', id).not('final_rank', 'is', null),
      ])
      const napakaBranja = oErr ?? vErr ?? uErr
      if (napakaBranja) throw napakaBranja
      const stObstojecih = (obstojece ?? []).length

      if (stObstojecih > 0) {
        const vprasanje = 'Ponoven žreb pobriše obstoječi razpored'
          + ((vpisanih ?? 0) > 0 ? ` in ${sklanjaj(vpisanih ?? 0, VPISANI_IZIDI)}` : '')
          + ((uvrscenih ?? 0) > 0
            ? ', pa tudi končni vrstni red — prvenstvo do vpisa vseh izidov ne bo štelo za rang lestvico'
            : '')
          + '. Nadaljujem?'
        if (!window.confirm(vprasanje)) return

        // Skupina s seboj pobriše ekipe in tekme (ON DELETE CASCADE). RLS
        // zavrne brisanje brez napake, zato preverimo, da so izginile VSE —
        // sicer bi nova skupina obstajala poleg stare.
        const { data: izbrisane, error: delErr } = await supabase
          .from('tournament_groups').delete().eq('tournament_id', id).select('id')
        if (delErr) throw delErr
        if ((izbrisane ?? []).length < stObstojecih) {
          setMessage(brezUcinka('Obstoječega razporeda', 'brisanje'))
          await load()
          return
        }
      }

      // Vrstni red = žrebane številke 1..N: ročno vpisane ali naključne (Fisher-Yates).
      const vrstni = [...potrjene]
      if (rocno) {
        vrstni.sort((a, b) => (rocno[a.id] ?? 0) - (rocno[b.id] ?? 0))
      } else {
        for (let i = vrstni.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [vrstni[i], vrstni[j]] = [vrstni[j], vrstni[i]]
        }
      }
      const razpored = razporedVsakZVsakim(vrstni.length)

      // Končni vrstni red prejšnjega žreba ne velja več.
      const { error: rankErr } = await supabase.from('tournament_registrations')
        .update({ final_rank: null }).eq('tournament_id', id).not('final_rank', 'is', null)
      if (rankErr) throw rankErr

      const { data: skupina, error: gErr } = await supabase.from('tournament_groups')
        .insert({ tournament_id: id, group_number: 1, status: 'pending', group_size: vrstni.length })
        .select('id').single()
      if (gErr) throw gErr

      const { data: ekipe, error: tErr } = await supabase.from('group_teams')
        .insert(vrstni.map((r, i) => ({ group_id: skupina.id, registration_id: r.id, seed: i + 1 })))
        .select('id, seed')
      if (tErr) throw tErr
      const poStevilki = new Map((ekipe ?? []).map(e => [e.seed as number, e.id as string]))

      const { error: mErr } = await supabase.from('matches').insert(razpored.map(tekma => ({
        tournament_id: id,
        group_id: skupina.id,
        stage: 'group',
        // 'r' kot pri prvenstvih vsak z vsakim, vnesenih pred tem orodjem.
        // CHECK posebne vrste ne pozna, prikaz vsak z vsakim pa vrste ne bere.
        match_type: 'r',
        match_number: tekma.stevilka,
        team_a_id: poStevilki.get(tekma.a) ?? null,
        team_b_id: poStevilki.get(tekma.b) ?? null,
        is_bye: false,
        status: 'pending',
      })))
      if (mErr) throw mErr

      // Ročni obrazec naj kaže pravkar shranjeni žreb, ne prejšnjega.
      setRrStevilke(Object.fromEntries(vrstni.map((r, i) => [r.id, String(i + 1)])))
      const jePar = jeParnoTekmovanje(tournament?.format, tournament?.discipline_type)
      setMessage(`✓ ${rocno ? 'Številke iz žreba shranjene' : 'Žreb opravljen'}: ${sklanjaj(vrstni.length, jePar ? PARI : TEKMOVALCI)}, ${sklanjaj(razpored.length, TEKME)}`)
      await load()
    } catch (err) {
      setMessage('❌ Napaka pri žrebu: ' + (err as Error).message)
      // Po delni napaki (npr. skupina vstavljena, tekme ne) uskladi zaslon z
      // bazo, da naslednji poskus vidi, kaj je res tam.
      await load()
    } finally {
      setDrawLoading(false)
    }
  }

  async function handleKnockoutDraw() {
    const confirmed = registrations.filter(r => r.status === 'confirmed')
    if (confirmed.length < 2) { setMessage('❌ Premalo potrjenih prijav (najmanj 2)'); return }
    if (groups.length > 0 && !confirm('Ponoven žreb izbriše obstoječo mrežo. Nadaljujem?')) return
    setDrawLoading(true); setMessage('')
    try {
      const rang = await computeRangLestvica({ sveze: true })
      const rangPoints = rangPoIgralcu(tournament?.category, rang.byCategory, spoliIgralcev(registrations))
      const regs = confirmed.map(r => ({ id: r.id, player1_id: r.player1_id, player2_id: r.player2_id }))
      const res = await drawKnockout(id!, regs, rangPoints, {
        thirdPlace: koThirdPlace,
        jePar: jeParnoTekmovanje(tournament?.format, tournament?.discipline_type),
      })
      setMessage(`✓ Izločilni žreb opravljen: mreža ${res.bracket} (${res.teams} ekip)`)
      await load()
    } catch (err) {
      setMessage('❌ Napaka pri žrebu: ' + (err as Error).message)
    }
    setDrawLoading(false)
  }

  /** Ime ekipe (group_teams.id) za prikaz v izločilnem delu. */
  function koTeamName(teamId: string | null): string {
    if (!teamId) return '—'
    const gt = groupTeams.find(g => g.id === teamId)
    return gt?.registration ? teamDisplayName(gt.registration) : '?'
  }

  /** Prisotni izločilni krogi v vrstnem redu (r16 → … → final). */
  function koPresentStages(): MatchStage[] {
    const present = new Set(koMatches.map(m => m.stage))
    return KO_STAGE_ORDER.filter(s => present.has(s))
  }

  /**
   * Zamenjava ekip v PRVEM izločilnem krogu s klikom–klikom (kot pri skupinah).
   * Prvi klik izbere ekipo, drugi jo zamenja z drugo. Deluje le na neodigranih
   * tekmah (brez rezultata), ker menjava odigrane tekme bi razveljavila rezultat.
   * Ker so tekme prvega kroga neodigrane, naslednji krogi ostanejo prazni —
   * dodatnega čiščenja ni.
   */
  async function koSwapFirstRound(matchId: string, slot: 'a' | 'b') {
    const teamOf = (m: KoMatchRow | undefined, s: 'a' | 'b') => (s === 'a' ? m?.team_a_id : m?.team_b_id) ?? null
    const tgt = koMatches.find(m => m.id === matchId)
    if (!tgt || teamOf(tgt, slot) === null) return
    if (!koSwapSource) { setKoSwapSource({ matchId, slot }); return }
    if (koSwapSource.matchId === matchId && koSwapSource.slot === slot) { setKoSwapSource(null); return }

    const srcM = koMatches.find(m => m.id === koSwapSource.matchId)
    if (!srcM) { setKoSwapSource(null); return }
    if (srcM.winner_id || tgt.winner_id) { setMessage('❌ Ene od tekem ni mogoče urejati (že odigrana)'); setKoSwapSource(null); return }
    const srcTeam = teamOf(srcM, koSwapSource.slot)
    const tgtTeam = teamOf(tgt, slot)
    const col = (s: 'a' | 'b') => (s === 'a' ? 'team_a_id' : 'team_b_id')

    // Zamenjaj ekipi: znotraj iste tekme z enim update-om, sicer z dvema.
    if (srcM.id === tgt.id) {
      await supabase.from('matches').update({ [col(koSwapSource.slot)]: tgtTeam, [col(slot)]: srcTeam }).eq('id', srcM.id)
    } else {
      await Promise.all([
        supabase.from('matches').update({ [col(koSwapSource.slot)]: tgtTeam }).eq('id', srcM.id),
        supabase.from('matches').update({ [col(slot)]: srcTeam }).eq('id', tgt.id),
      ])
    }
    setKoSwapSource(null)
    setMessage('✓ Ekipi zamenjani')
    await load()
  }

  /** Krogi, ki jih je mogoče na novo sestaviti/žrebati (za vsakega: napredovale ekipe). */
  function redrawableRounds() {
    const present = koPresentStages()
    const out: Array<{ stage: MatchStage; advancing: Array<{ teamId: string; label: string }>; feederComplete: boolean }> = []
    for (let i = 1; i < present.length; i++) {
      const stage = present[i]
      const matchCount = koMatches.filter(m => m.stage === stage).length
      if (matchCount < 2) continue // finale (1 tekma) — brez žreba
      const feederMatches = koMatches.filter(m => m.stage === present[i - 1]).sort((a, b) => a.match_number - b.match_number)
      const feederComplete = feederMatches.length > 0 && feederMatches.every(m => !!m.winner_id)
      const advancing = feederMatches
        .filter(m => m.winner_id)
        .map(m => ({ teamId: m.winner_id as string, label: koTeamName(m.winner_id) }))
      out.push({ stage, advancing, feederComplete })
    }
    return out
  }

  /** Na novo sestavi (samodejno/žreb/ročno) izbrani krog + počisti vse naslednje. */
  async function redrawRound(stage: MatchStage) {
    const present = koPresentStages()
    const idx = present.indexOf(stage)
    const feederMatches = koMatches.filter(m => m.stage === present[idx - 1]).sort((a, b) => a.match_number - b.match_number)
    if (feederMatches.some(m => !m.winner_id)) { setMessage('❌ Prejšnji krog ni dokončan'); return }
    const teams = feederMatches.map(m => m.winner_id as string)
    const method = koRoundMethod[stage] ?? 'auto'

    let pairs: Array<[string, string]>
    if (method === 'manual') {
      const mp = koRoundPairs[stage] ?? []
      const used = mp.flat().filter(Boolean)
      if (used.length !== teams.length || new Set(used).size !== teams.length) {
        setMessage('❌ Ročni pari: vsaka ekipa mora biti izbrana natanko enkrat'); return
      }
      pairs = mp
    } else if (method === 'draw') {
      const ids = [...teams]
      for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]] }
      pairs = []
      for (let i = 0; i < ids.length; i += 2) pairs.push([ids[i], ids[i + 1]])
    } else {
      pairs = []
      for (let i = 0; i < teams.length; i += 2) pairs.push([teams[i], teams[i + 1]])
    }

    if (!window.confirm(`Ponovni žreb kroga »${stageLabel(stage)}« pobriše rezultate tega in vseh naslednjih krogov. Nadaljujem?`)) return

    const targetMatches = koMatches.filter(m => m.stage === stage).sort((a, b) => a.match_number - b.match_number)
    for (let i = 0; i < targetMatches.length; i++) {
      const p = pairs[i] ?? ['', '']
      await supabase.from('matches').update({
        team_a_id: p[0] || null, team_b_id: p[1] || null, winner_id: null, score_a: null, score_b: null, status: 'pending', is_bye: false,
      }).eq('id', targetMatches[i].id)
    }
    // Počisti naslednje kroge + tekmo za 3. mesto (pari se spremenijo, zato so nadaljnji krogi neveljavni).
    for (const ds of [...present.slice(idx + 1), 'third_place' as MatchStage]) {
      await supabase.from('matches').update({
        team_a_id: null, team_b_id: null, winner_id: null, score_a: null, score_b: null, status: 'pending', is_bye: false,
      }).eq('tournament_id', id).eq('stage', ds)
    }
    setMessage(`✓ Krog »${stageLabel(stage)}« na novo sestavljen (${method === 'manual' ? 'ročno' : method === 'draw' ? 'žreb' : 'samodejno'})`)
    await load()
  }

  /** Doda ali odstrani tekmo za 3. mesto na obstoječi izločilni mreži. */
  async function toggleThirdPlace() {
    const exists = koMatches.some(m => m.stage === 'third_place')
    if (exists) {
      if (!window.confirm('Odstranim tekmo za 3. mesto? Njen rezultat (če obstaja) bo izbrisan.')) return
      await supabase.from('matches').delete().eq('tournament_id', id).eq('stage', 'third_place')
      setMessage('✓ Tekma za 3. mesto odstranjena')
    } else {
      const sf = koMatches.filter(m => m.stage === 'sf').sort((a, b) => a.match_number - b.match_number)
      if (sf.length < 2) { setMessage('❌ Tekma za 3. mesto ni mogoča (ni polfinala)'); return }
      const loserOf = (m: KoMatchRow) => m.winner_id ? (m.winner_id === m.team_a_id ? m.team_b_id : m.team_a_id) : null
      const { error } = await supabase.from('matches').insert({
        tournament_id: id, group_id: null, stage: 'third_place', match_type: 'knockout',
        match_number: 1, team_a_id: loserOf(sf[0]), team_b_id: loserOf(sf[1]), winner_id: null,
        score_a: null, score_b: null, is_bye: false, status: 'pending',
      })
      if (error) { setMessage('❌ Napaka: ' + error.message); return }
      setMessage('✓ Tekma za 3. mesto dodana')
    }
    await load()
  }

  /** Napredovalci iz skupin (1. in 2. mesto vsake skupine) — za sestavo izločilnih parov. */
  async function fetchQualifiers(): Promise<KoQualifier[]> {
    const { data: gm } = await supabase.from('matches')
      .select('group_id, match_number, winner_id')
      .eq('tournament_id', id).eq('stage', 'group').eq('status', 'completed')
    const gmr = (gm ?? []) as Array<{ group_id: string; match_number: number; winner_id: string | null }>
    const nameByTeam = new Map(groupTeams.map(gt => [gt.id, gt.registration ? teamDisplayName(gt.registration) : '?']))
    const quals: KoQualifier[] = []
    for (const g of [...groups].sort((a, b) => a.group_number - b.group_number)) {
      const size = g.group_size ?? 4
      const winnersMatchNum = size <= 4 ? 3 : 7
      const lastMatchNum = size <= 4 ? 5 : 9
      const gMatches = gmr.filter(m => m.group_id === g.id)
      const found: Array<[1 | 2, string | null | undefined]> = [
        [1, gMatches.find(m => m.match_number === winnersMatchNum)?.winner_id],
        [2, gMatches.find(m => m.match_number === lastMatchNum)?.winner_id],
      ]
      for (const [pos, wid] of found) {
        if (wid) quals.push({
          teamId: wid, groupNumber: g.group_number, position: pos,
          label: `${nameByTeam.get(wid) ?? '?'} (S${g.group_number}·${pos}.)`,
        })
      }
    }
    return quals
  }

  /** Samodejno križanje po skupinah: prvi iz skupine i proti drugemu iz skupine
   *  (G+1−i); prvi in drugi iz iste skupine se srečata šele v finalu. */
  function autoSeedPairs(quals: KoQualifier[]): Array<[string | null, string | null]> {
    const byGroup = (a: KoQualifier, b: KoQualifier) => a.groupNumber - b.groupNumber
    const winners = quals.filter(q => q.position === 1).sort(byGroup).map(q => q.teamId)
    const runners = quals.filter(q => q.position === 2).sort(byGroup).map(q => q.teamId)
    return crossPairs(winners, runners)
  }

  /** Razdeli napredovalce na direktne (skupine 4/5) in dodatne (skupine 3),
   *  urejene po nosilnem vrstnem redu (najprej zmagovalci, nato drugi; po skupini). */
  function splitQualifiers(quals: KoQualifier[]): { direct: KoQualifier[]; extra: KoQualifier[] } {
    const sizeByGroup = new Map(groups.map(g => [g.group_number, g.group_size ?? 4]))
    const isExtra = (gn: number) => (sizeByGroup.get(gn) ?? 4) === 3
    const ord = (qs: KoQualifier[]) => [
      ...qs.filter(q => q.position === 1).sort((a, b) => a.groupNumber - b.groupNumber),
      ...qs.filter(q => q.position === 2).sort((a, b) => a.groupNumber - b.groupNumber),
    ]
    return { direct: ord(quals.filter(q => !isExtra(q.groupNumber))), extra: ord(quals.filter(q => isExtra(q.groupNumber))) }
  }

  /**
   * Privzeti razpored predkola s KRIŽANJEM po skupinah (za samodejni razpored in
   * za začetno stanje ročnega urejevalnika). Za vsako tekmo naslednjega kroga (M
   * tekem) sestavi: direktno ekipo (bye) in predtekmo dveh dodatnih ekip. Direktni
   * zmagovalci gredo v zgornjo polovico, drugouvrščeni v spodnjo (zrcalno), tako da
   * sta prvi in drugi iste direktne skupine v nasprotnih polovicah. Predtekme
   * križajo dodatne zmagovalce z drugouvrščenimi zrcalne skupine — enako načelo.
   *
   * `editable` = ali struktura sploh dopušča ta model (vsaka tekma naslednjega
   * kroga = natanko 1 direktna + 1 predtekma): #direktnih = M, #dodatnih = 2M, M sod.
   */
  function defaultPreSlots(quals: KoQualifier[]): { slots: KoPreSlot[]; editable: boolean } {
    const { direct, extra } = splitQualifiers(quals)
    const dW = direct.filter(q => q.position === 1).map(q => q.teamId)  // direktni zmagovalci, po skupini
    const dR = direct.filter(q => q.position === 2).map(q => q.teamId)  // direktni drugouvrščeni
    const eW = extra.filter(q => q.position === 1).map(q => q.teamId)   // dodatni zmagovalci
    const eR = extra.filter(q => q.position === 2).map(q => q.teamId)   // dodatni drugouvrščeni
    const M = direct.length  // število tekem naslednjega kroga (vsaka direktna ekipa = 1 bye)
    const editable = M >= 2 && M % 2 === 0 && extra.length === 2 * M && dW.length === dR.length
    const slots: KoPreSlot[] = []
    for (let k = 0; k < M; k++) {
      // Zgornja polovica (k<M/2) = direktni zmagovalci; spodnja = drugouvrščeni (zrcalno).
      const directTeam = k < dW.length ? dW[k] : (dR[M - 1 - k] ?? '')
      slots.push({ direct: directTeam ?? '', extraA: eW[k] ?? '', extraB: eR[M - 1 - k] ?? '' })
    }
    return { slots, editable }
  }

  /** Naloži napredovalce (ko odpreš zavihek Izločilni del) + pripravi privzete ročne pare. */
  async function loadKoQualifiers() {
    const quals = await fetchQualifiers()
    setKoQualifiers(quals)
    // Privzeti ročni pari = samodejni razpored — le če je napredovalcev potenca 2 (≥2).
    const n = quals.length
    if (n >= 2 && (n & (n - 1)) === 0) {
      setKoPairs(autoSeedPairs(quals).map(([a, b]) => [a ?? '', b ?? ''] as [string, string]))
    } else {
      setKoPairs([])
    }
    // Konfiguracija z dodatnim predkolom: pripravi privzeti ročni razpored po tekmah 1/16.
    const confirmedN = registrations.filter(r => r.status === 'confirmed').length
    const dist = suggestGroupDistribution(confirmedN, groups.length || undefined)
    if (dist.extraStage) {
      const { slots, editable } = defaultPreSlots(quals)
      setKoPreSlots(slots)
      setKoPreEditable(editable)
      if (!editable) setKoExtraMethod('auto')
    } else {
      setKoPreSlots([])
      setKoPreEditable(false)
    }
  }

  /** Skupine v obliki, ki jo pozna motor načrta. */
  function skupineZaNacrt() {
    return groups.map(g => ({ stevilka: g.group_number, velikost: (g.group_size ?? 4) as 3 | 4 | 5 }))
  }

  /**
   * Varovalo pred mrežo napačne velikosti.
   *
   * Staro preverjanje je gledalo, ali je število ZNANIH napredovalcev potenca
   * 2 — ne pa, ali jih je toliko, kolikor jih mora biti. Sredi skupinskega
   * dela je »lepo« število pogosto potenca 2, zato je šlo skozi in tiho
   * zgradilo prepolovljeno mrežo; ker insertKnockoutBracket najprej pobriše
   * vse izločilne tekme, bi napačen pritisk povozil že pravilno mrežo.
   */
  function napredovalciSoPopolni(quals: KoQualifier[]): boolean {
    const znani = new Map(quals.map(q => [kljucMesta({ skupina: q.groupNumber, mesto: q.position }), q.teamId]))
    const p = pripravljenostIzlocilnih(skupineZaNacrt(), znani)
    if (!p.pripravljeno) { setMessage(`❌ ${p.sporocilo}`); return false }
    return true
  }

  async function generateKnockout() {
    if (!window.confirm('Ustvarjanje izločilnega dela pobriše morebitne obstoječe izločilne tekme in njihove rezultate. Nadaljujem?')) return
    setMessage('')
    try {
      const confirmed = registrations.filter(r => r.status === 'confirmed')
      const dist = suggestGroupDistribution(confirmed.length, groups.length || undefined)

      // Konfiguracija z dodatnim (pred)krogom (skupine niso potenca 2) → sklenjena
      // mreža z bye za direktne napredovalce.
      if (dist.extraStage !== null) { await generateKnockoutWithPreRound(dist); return }

      const quals = await fetchQualifiers()
      if (!napredovalciSoPopolni(quals)) return
      const n = quals.length
      if (n < 2) { setMessage('Ni dovolj napredovalcev za izločilni del'); return }
      if ((n & (n - 1)) !== 0) { setMessage(`Število napredovalcev (${n}) ni potenca 2 — izločilni del ni mogoč`); return }

      let pairs: Array<[string | null, string | null]>
      if (koMethod === 'manual') {
        const flat = koPairs.flat()
        const used = flat.filter(Boolean)
        if (used.length !== n || new Set(used).size !== n) {
          setMessage('❌ Ročni pari: vsaka ekipa mora biti izbrana natanko enkrat'); return
        }
        pairs = koPairs.map(([a, b]) => [a || null, b || null])
      } else if (koMethod === 'draw') {
        const ids = quals.map(q => q.teamId)
        for (let i = ids.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]
        }
        pairs = []
        for (let i = 0; i < ids.length; i += 2) pairs.push([ids[i], ids[i + 1]])
      } else {
        pairs = autoSeedPairs(quals)
      }

      await insertKnockoutBracket(id!, pairs, { thirdPlace: koThirdPlace })
      setMessage(`✓ Izločilni del ustvarjen (${koMethod === 'manual' ? 'ročno' : koMethod === 'draw' ? 'žreb' : 'samodejno'})`)
      load()
    } catch (err) {
      setMessage('Napaka: ' + (err as Error).message)
    }
  }

  /**
   * Izločilna mreža za konfiguracije z DODATNIM (pred)krogom — ko število skupin
   * ni potenca 2 (npr. 24 skupin → predkolo 1/32 → 1/16). Zgradi se ENA sklenjena
   * mreža (predkolo → … → finale), zato izločilni del napreduje enako kot pri
   * vsakem drugem turnirju (prek `propagateKnockout`).
   *
   * Ključ: mreža ima velikost 2×`targetKnockout`. Direktni napredovalci (skupine,
   * ki gredo naravnost naprej) so najvišji nosilci in dobijo bye skozi predkolo;
   * dodatni napredovalci (skupine po 3) so nižji nosilci in predkolo odigrajo med
   * sabo. Ker je število direktnih napredovalcev natanko enako številu praznih
   * mest v mreži te velikosti, bye pripade prav vsem direktnim — in nihče od njih
   * ne pade v predkolo. Prej je ta veja vpisala dva NEPOVEZANA kroga (predkolo +
   * 1/16 z direktnimi, ki so igrali med sabo), zato zmagovalci predkola niso imeli
   * kam napredovati in izločilnega dela ni bilo mogoče odigrati do konca.
   */
  async function generateKnockoutWithPreRound(dist: GroupDistribution) {
    const quals = await fetchQualifiers()
    // Isto varovalo kot v veji brez predkola — ta je preverjala samo »manj kot
    // dva«, kar je še ohlapneje.
    if (!napredovalciSoPopolni(quals)) return
    const { direct, extra } = splitQualifiers(quals)
    if (direct.length + extra.length < 2) { setMessage('Ni dovolj napredovalcev za izločilni del'); return }

    let pairs: Array<[string | null, string | null]>
    if (koExtraMethod === 'manual' && koPreEditable) {
      // Ročni razpored po tekmah naslednjega kroga: vsak slot = 1 direktna + 1 predtekma.
      const directIds = koPreSlots.map(s => s.direct)
      const extraIds = koPreSlots.flatMap(s => [s.extraA, s.extraB])
      const wantDirect = new Set(direct.map(q => q.teamId))
      const wantExtra = new Set(extra.map(q => q.teamId))
      if (directIds.some(x => !x) || extraIds.some(x => !x)) {
        setMessage('❌ Ročni razpored: vsa polja morajo biti izpolnjena'); return
      }
      if (new Set(directIds).size !== directIds.length || directIds.length !== wantDirect.size || directIds.some(x => !wantDirect.has(x))) {
        setMessage('❌ Ročni razpored: vsaka direktna ekipa mora biti izbrana natanko enkrat'); return
      }
      if (new Set(extraIds).size !== extraIds.length || extraIds.length !== wantExtra.size || extraIds.some(x => !wantExtra.has(x))) {
        setMessage('❌ Ročni razpored: vsaka dodatna ekipa mora biti izbrana natanko enkrat'); return
      }
      pairs = preRoundFirstRoundPairs(koPreSlots)
    } else {
      // Samodejno: križanje po skupinah (direktni bye + predtekma dodatnih), če
      // struktura dopušča; sicer nosilni razpored (bye najvišjim nosilcem).
      const { slots, editable } = defaultPreSlots(quals)
      pairs = editable
        ? preRoundFirstRoundPairs(slots)
        : pairsFromSeededTeams([...direct.map(q => q.teamId), ...extra.map(q => q.teamId)])
    }

    await insertKnockoutBracket(id!, pairs, { thirdPlace: koThirdPlace })
    const preLabel = dist.extraStage ? `predkolo ${stageLabel(dist.extraStage)} → ` : ''
    const how = koExtraMethod === 'manual' && koPreEditable ? 'ročno' : 'samodejno'
    setMessage(`✓ Izločilni del ustvarjen (${how}) — ${preLabel}${stageLabel(dist.directStage)}`)
    load()
  }

  if (loading) return <div className="flex items-center justify-center min-h-[50vh]"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-bocce-green" /></div>
  if (error) return <div className="text-center py-12 text-red-500">Napaka: {error}</div>
  if (!tournament) return <div className="text-center py-12 text-gray-400">Turnir ni najden</div>

  const isPair = jeParnoTekmovanje(tournament?.format, tournament?.discipline_type)

  const confirmed = registrations.filter(r => r.status === 'confirmed')
  const pending = registrations.filter(r => r.status === 'pending')
  const rejected = registrations.filter(r => r.status === 'rejected')
  // Za ŽREB skupin: predogled po (morebiti ročno vpisanem) številu skupin.
  const dist: GroupDistribution = suggestGroupDistribution(confirmed.length, manualGroups || undefined)
  // Za IZLOČILNI del: dejansko že izžrebane skupine določajo konfiguracijo
  // (predkolo/direktno). Sicer bi zavihek napačno bral manualGroups (predogled
  // žreba) in npr. pri 24 skupinah ne bi ponudil predkolnega (1/32) razporeda.
  const koDist: GroupDistribution = suggestGroupDistribution(confirmed.length, groups.length || undefined)

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex items-center justify-between gap-3 mb-2">
        {/*
          Vodja tekmovanja ni admin: /admin/turnirji je za njim zaprt in
          »Nazaj« bi ga vrglo na domačo stran. Zato pelje na njegov seznam.
        */}
        <Link to={isAdmin ? '/admin/turnirji' : '/admin/moja-tekmovanja'}
          className="text-sm text-gray-500 hover:text-bocce-green">← Nazaj</Link>
        <a
          href={`${tournament.kind === 'championship' ? '/prvenstva' : '/turnirji'}/${id}`}
          target="_blank" rel="noopener noreferrer"
          className="text-sm bg-bocce-green text-white px-3 py-1.5 rounded-lg hover:bg-bocce-green-light transition-colors">
          Odpri javno stran (vnos rezultatov) ↗
        </a>
      </div>
      <h1 className="text-2xl font-bold text-gray-800 mb-1">{tournament.name}</h1>
      <p className="text-sm text-gray-500 mb-6">{tournament.date} · {tournament.location}</p>

      {message && (
        <div className={`mb-4 px-4 py-3 rounded-lg text-sm ${message.startsWith('✓') ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
          {message}
        </div>
      )}

      {/*
        GLAVNI SODNIK / VODJA TEKMOVANJA
        Dodeli ga admin; vpisuje pa izide dodeljeni sam, tudi če ni admin.
        Nedodeljeno je pri izbijanju vredno opozorila — izide bi tam sicer
        lahko vpisal samo admin, kar je prav tisto, kar nas je prineslo sem.
      */}
      <div className="bg-white border border-gray-200 rounded-xl px-4 py-3 mb-6">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-sm font-semibold text-gray-700">Glavni sodnik / vodja tekmovanja</span>
          {isAdmin ? (
            <select value={tournament.chief_judge_id ?? ''} disabled={sodnikBusy}
              onChange={e => shraniGlavnegaSodnika(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm bg-white focus:ring-2 focus:ring-bocce-green outline-none disabled:opacity-50">
              <option value="">— ni dodeljen —</option>
              {judges.map(j => <option key={j.id} value={j.id}>{j.full_name}</option>)}
            </select>
          ) : (
            <span className="text-sm text-gray-600">
              {judges.find(j => j.id === tournament.chief_judge_id)?.full_name ?? 'ti'}
            </span>
          )}
        </div>
        <p className="text-xs text-gray-400 mt-1.5">
          {isAdmin
            ? 'Dodeljeni vpisuje izide in končni vrstni red tega tekmovanja, tudi če ni admin. Kdor na seznamu ni, potrebuje v Uporabnikih vlogo Sodnik.'
            : 'Vpisuješ izide in končni vrstni red ter opraviš žreb (tudi žreb v živo) tega tekmovanja. Tekmovanja samega ne moreš urejati.'}
        </p>
        {isAdmin && !tournament.chief_judge_id && tournament.format === 'izbijanje' && (
          <p className="text-xs text-amber-600 mt-1">
            Ni dodeljen — izide lahko doslej vpiše samo admin.
          </p>
        )}
      </div>

      {/*
        DISCIPLINA
        Določa troje: ali se prijavlja par ali posameznik, kje je meja
        rezultata in katera izdaja prvenstva je to na rang lestvici. Zato
        sprememba gre skozi potrditev — ne pa skozi prepoved, ker je prav
        nemožnost popravka tista, ki je sodnika zaklenila.
      */}
      <div className="bg-white border border-gray-200 rounded-xl px-4 py-3 mb-6">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-sm font-semibold text-gray-700">Disciplina</span>
          {isAdmin ? (
            <select value={tournament.discipline_type ?? ''} disabled={disciplinaBusy}
              onChange={e => shraniDisciplino(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm bg-white focus:ring-2 focus:ring-bocce-green outline-none disabled:opacity-50">
              <option value="">— ni vpisana —</option>
              {DISCIPLINE_TEKMOVANJ.map(d => (
                <option key={d} value={d}>{OZNAKE_DISCIPLIN[d]}</option>
              ))}
            </select>
          ) : (
            <span className="text-sm text-gray-600">{oznakaDiscipline(tournament.discipline_type)}</span>
          )}
        </div>
        <p className="text-xs text-gray-400 mt-1.5">
          Določa, ali se prijavlja par ali posameznik, in zgornjo mejo rezultata —
          balinanje se igra na 13 točk, igra v krog in izbijanja ne.
        </p>
        {isAdmin && !tournament.discipline_type && (
          <p className="text-xs text-amber-600 mt-1">
            Ni vpisana — tekmovanje se obravnava po sistemu tekmovanja, kar pri točkovnih
            disciplinah ni nujno prav.
          </p>
        )}
      </div>

      <div className="flex gap-1 mb-6 border-b border-gray-200">
        {(tournament.format === 'izbijanje'
          ? [
              { key: 'registrations' as Tab, label: `Prijave (${registrations.length})` },
              { key: 'izbijanje' as Tab, label: 'Grafikon in izidi' },
            ]
          : tournament.format === 'knockout'
          ? [
              { key: 'registrations' as Tab, label: `Prijave (${registrations.length})` },
              { key: 'draw' as Tab, label: `Izločilni žreb${groups.length ? ' ✓' : ''}` },
            ]
          : tournament.format === 'round_robin'
          ? [
              { key: 'registrations' as Tab, label: `Prijave (${registrations.length})` },
              { key: 'draw' as Tab, label: `Žreb in razpored${groups.length ? ' ✓' : ''}` },
            ]
          : [
              { key: 'registrations' as Tab, label: `Prijave (${registrations.length})` },
              { key: 'draw' as Tab, label: `Žreb skupin (${groups.length})` },
              { key: 'knockout' as Tab, label: 'Izločilni del' },
            ]
        ).map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors -mb-px
              ${tab === t.key ? 'border-bocce-green text-bocce-green' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'izbijanje' && (
        <div className="space-y-4">
          <IzbijanjeTabela
            prijave={registrations.filter(r => r.status === 'confirmed').map(imeIzbijanja)}
            izidi={izbijanje}
            shrani={shraniIzbijanje}
            zaposlen={izbijanjeBusy}
          />
          <div className="flex items-center gap-3 flex-wrap">
            <button onClick={zapisiVrstniRedIzbijanja}
              className="bg-bocce-green text-white text-sm px-4 py-2 rounded-lg hover:bg-bocce-green/90 transition-colors">
              Zapiši končni vrstni red
            </button>
            <span className="text-xs text-gray-400">
              Šele s tem se uvrstitve prenesejo na rang lestvico.
            </span>
          </div>
        </div>
      )}

      {/* Registrations tab */}
      {tab === 'registrations' && (
        <div>
          {/* Manual add form */}
          <div className="mb-6">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-gray-700">Ročno dodaj ekipo</h3>
              <button
                onClick={() => { setShowAddForm(v => !v); loadPlayers() }}
                className="text-sm bg-bocce-green text-white px-3 py-1.5 rounded-lg hover:bg-bocce-green-light transition-colors">
                {showAddForm ? '✕ Zapri' : '+ Dodaj ekipo'}
              </button>
            </div>
            {showAddForm && (
              <form onSubmit={handleManualRegister}
                className="bg-bocce-green/5 border border-bocce-green/20 rounded-xl p-4 space-y-3">
                <div className={`grid gap-3 ${isPair ? 'sm:grid-cols-2' : ''}`}>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium text-gray-600">Igralec 1 *</label>
                      <label className="flex items-center gap-1 text-xs text-gray-500 cursor-pointer select-none">
                        <input type="checkbox" checked={addForm.guest1}
                          onChange={e => setAddForm(f => ({ ...f, guest1: e.target.checked }))} />
                        Neregistriran / tuji
                      </label>
                    </div>
                    {addForm.guest1 ? (
                      <div className="space-y-2">
                        <select
                          value={addForm.guest1Id}
                          onChange={e => setAddForm(f => ({ ...f, guest1Id: e.target.value }))}
                          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-bocce-green outline-none">
                          <option value="">Izberi tujega igralca...</option>
                          {guestPlayers.map(g => (
                            <option key={g.id} value={g.id}>{g.full_name}{g.club ? ` — ${g.club}` : ''}</option>
                          ))}
                          <option value="__new__">+ Nov tuji igralec…</option>
                        </select>
                        {addForm.guest1Id === '__new__' && (
                          <input
                            type="text"
                            value={addForm.guest1NewName}
                            onChange={e => setAddForm(f => ({ ...f, guest1NewName: e.target.value }))}
                            placeholder="Ime in priimek novega tujega igralca"
                            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-bocce-green outline-none" />
                        )}
                      </div>
                    ) : (
                      <select
                        required
                        value={addForm.player1}
                        onChange={e => setAddForm(f => ({ ...f, player1: e.target.value }))}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-bocce-green outline-none">
                        <option value="">Izberi igralca...</option>
                        {players.map(p => (
                          <option key={p.id} value={p.id} disabled={isPair && !addForm.guest2 && p.id === addForm.player2}>
                            {oznakaIgralca(p, { klub: true })}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  {isPair && (
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-medium text-gray-600">Igralec 2 *</label>
                        <label className="flex items-center gap-1 text-xs text-gray-500 cursor-pointer select-none">
                          <input type="checkbox" checked={addForm.guest2}
                            onChange={e => setAddForm(f => ({ ...f, guest2: e.target.checked }))} />
                          Neregistriran / tuji
                        </label>
                      </div>
                      {addForm.guest2 ? (
                        <div className="space-y-2">
                          <select
                            value={addForm.guest2Id}
                            onChange={e => setAddForm(f => ({ ...f, guest2Id: e.target.value }))}
                            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-bocce-green outline-none">
                            <option value="">Izberi tujega igralca...</option>
                            {guestPlayers.map(g => (
                              <option key={g.id} value={g.id}>{g.full_name}{g.club ? ` — ${g.club}` : ''}</option>
                            ))}
                            <option value="__new__">+ Nov tuji igralec…</option>
                          </select>
                          {addForm.guest2Id === '__new__' && (
                            <input
                              type="text"
                              value={addForm.guest2NewName}
                              onChange={e => setAddForm(f => ({ ...f, guest2NewName: e.target.value }))}
                              placeholder="Ime in priimek novega tujega igralca"
                              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-bocce-green outline-none" />
                          )}
                        </div>
                      ) : (
                        <select
                          required
                          value={addForm.player2}
                          onChange={e => setAddForm(f => ({ ...f, player2: e.target.value }))}
                          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-bocce-green outline-none">
                          <option value="">Izberi partnerja...</option>
                          {players.map(p => (
                            <option key={p.id} value={p.id} disabled={!addForm.guest1 && p.id === addForm.player1}>
                              {oznakaIgralca(p, { klub: true })}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}
                </div>
                <div className="flex gap-2">
                  <button type="submit" disabled={addLoading}
                    className="bg-bocce-green text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-bocce-green-light transition-colors disabled:opacity-50">
                    {addLoading ? 'Dodajam...' : 'Dodaj in potrdi'}
                  </button>
                  <button type="button" onClick={() => setShowAddForm(false)}
                    className="border border-gray-300 text-gray-600 px-4 py-2 rounded-lg text-sm hover:bg-gray-50 transition-colors">
                    Prekliči
                  </button>
                </div>
              </form>
            )}
          </div>

          {pending.length > 0 && (
            <div className="mb-6">
              <h3 className="font-semibold text-gray-700 mb-3">Čakajo na potrditev ({pending.length})</h3>
              <div className="space-y-2">
                {pending.map(r => (
                  <div key={r.id} className="bg-yellow-50 border border-yellow-200 rounded-xl px-4 py-3 flex items-center justify-between gap-4">
                    <div>
                      <span className="font-medium text-gray-800">{r.player1?.full_name ?? r.guest1?.full_name ?? r.player1_name}{(r.player2_id || r.player2 || r.player2_guest_id || r.guest2 || r.player2_name) ? ` / ${r.player2?.full_name ?? r.guest2?.full_name ?? r.player2_name}` : ''}</span>
                      <p className="text-xs text-gray-500">{r.player1?.club ?? '—'} · {new Date(r.registered_at).toLocaleDateString('sl')}</p>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => confirmRegistration(r.id)}
                        className="text-xs bg-green-100 text-green-700 px-3 py-1.5 rounded-lg hover:bg-green-200 transition-colors">Potrdi</button>
                      <button onClick={() => rejectRegistration(r.id)}
                        className="text-xs bg-red-50 text-red-600 px-3 py-1.5 rounded-lg hover:bg-red-100 transition-colors">Zavrni</button>
                      <button onClick={() => deleteRegistration(r.id)}
                        className="text-xs bg-red-600 text-white px-3 py-1.5 rounded-lg hover:bg-red-700 transition-colors">Izbriši</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          {rejected.length > 0 && (
            <div className="mb-6">
              <h3 className="font-semibold text-gray-700 mb-3">Zavrnjene prijave ({rejected.length})</h3>
              <div className="space-y-2">
                {rejected.map(r => (
                  <div key={r.id} className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex items-center justify-between gap-4">
                    <div>
                      <span className="font-medium text-gray-800">{r.player1?.full_name ?? r.guest1?.full_name ?? r.player1_name}{(r.player2_id || r.player2 || r.player2_guest_id || r.guest2 || r.player2_name) ? ` / ${r.player2?.full_name ?? r.guest2?.full_name ?? r.player2_name}` : ''}</span>
                      <p className="text-xs text-gray-500">{r.player1?.club ?? '—'} · {new Date(r.registered_at).toLocaleDateString('sl')}</p>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => confirmRegistration(r.id)}
                        className="text-xs bg-green-100 text-green-700 px-3 py-1.5 rounded-lg hover:bg-green-200 transition-colors">
                        Obnovi
                      </button>
                      <button onClick={() => deleteRegistration(r.id)}
                        className="text-xs bg-red-600 text-white px-3 py-1.5 rounded-lg hover:bg-red-700 transition-colors">
                        Izbriši
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <h3 className="font-semibold text-gray-700 mb-3">Potrjene prijave ({confirmed.length})</h3>
            <div className="space-y-2">
              {confirmed.length === 0 ? (
                <p className="text-gray-400 italic text-sm">Ni potrjenih prijav</p>
              ) : (
                confirmed.map((r, i) => (
                  <div key={r.id} className="bg-white border border-gray-200 rounded-xl px-4 py-3">
                    {editingRegId === r.id ? (
                      <div className="space-y-3">
                        <p className="text-xs font-medium text-gray-500">Uredi prijavo #{i + 1}</p>
                        <div className="grid sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-gray-600 mb-1">Igralec 1</label>
                            <select
                              value={editForm.player1}
                              onChange={e => setEditForm(f => ({ ...f, player1: e.target.value }))}
                              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-bocce-green outline-none">
                              {players.map(p => (
                                <option key={p.id} value={p.id} disabled={p.id === editForm.player2}>
                                  {oznakaIgralca(p, { klub: true })}
                                </option>
                              ))}
                            </select>
                          </div>
                          {/*
                            Igralec 2 se pokaže pri parnih disciplinah, pri
                            posamičnih pa le, kadar prijava partnerja ŠE ima —
                            to je edina pot, da ga admin odstrani. Doslej je
                            ni bilo: obrazec je brez prazne izbire prazen niz
                            poslal v stolpec `uuid` in shranjevanje je padlo.
                          */}
                          {(isPair || r.player2_id) && (
                            <div>
                              <label className="block text-xs font-medium text-gray-600 mb-1">
                                {isPair ? 'Igralec 2' : 'Igralec 2 (s prejšnje discipline)'}
                              </label>
                              <select
                                value={editForm.player2}
                                onChange={e => setEditForm(f => ({ ...f, player2: e.target.value }))}
                                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-bocce-green outline-none">
                                {/* Samo pri posamični disciplini: pri parni bi
                                    bila to pot do tihega brisanja polovice ekipe. */}
                                {!isPair && <option value="">— brez partnerja —</option>}
                                {players.map(p => (
                                  <option key={p.id} value={p.id} disabled={p.id === editForm.player1}>
                                    {oznakaIgralca(p, { klub: true })}
                                  </option>
                                ))}
                              </select>
                              {!isPair && r.player2_id && (
                                <p className="text-xs text-amber-600 mt-1">
                                  Tekmovanje je posamično. Dokler je partner vpisan, se izpisuje v imenu
                                  ekipe, uvrstitev pa se točkuje za oba igralca.
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <button onClick={handleEditRegistration} disabled={editLoading}
                            className="bg-bocce-green text-white px-4 py-1.5 rounded-lg text-sm font-medium hover:bg-bocce-green-light transition-colors disabled:opacity-50">
                            {editLoading ? 'Shranjujem...' : 'Shrani'}
                          </button>
                          <button onClick={() => setEditingRegId(null)}
                            className="border border-gray-300 text-gray-600 px-4 py-1.5 rounded-lg text-sm hover:bg-gray-50 transition-colors">
                            Prekliči
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <span className="text-gray-400 text-sm w-6">{i + 1}.</span>
                          <div>
                            <span className="font-medium text-gray-800">{r.player1?.full_name ?? r.guest1?.full_name ?? r.player1_name}{(r.player2_id || r.player2 || r.player2_guest_id || r.guest2 || r.player2_name) ? ` / ${r.player2?.full_name ?? r.guest2?.full_name ?? r.player2_name}` : ''}</span>
                            <p className="text-xs text-gray-500">{r.player1?.club ?? '—'}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          {/* Urejanje podpira le registrirane igralce; gost (prosto ime) se lahko le odstrani. */}
                          {!r.player1_name && !r.player2_name && !r.player1_guest_id && !r.player2_guest_id && (
                            <button onClick={() => startEdit(r)} className="text-xs text-bocce-green hover:text-bocce-green-light">✎ Uredi</button>
                          )}
                          <button onClick={() => rejectRegistration(r.id)} className="text-xs text-red-500 hover:text-red-700">Zavrni</button>
                          <button onClick={() => deleteRegistration(r.id)} className="text-xs text-white bg-red-600 hover:bg-red-700 px-2 py-1 rounded">Izbriši</button>
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Draw tab */}
      {tab === 'draw' && tournament.format === 'round_robin' && (() => {
        const napakaStevila = preveriSteviloEkip(confirmed.length)
        const n = confirmed.length
        const skupina = groups[0]
        const ekipe = skupina
          ? groupTeams.filter(gt => gt.group_id === skupina.id).sort((a, b) => a.seed - b.seed)
          : []
        const imeEkipe = (gtId: string | null) => {
          const gt = groupTeams.find(x => x.id === gtId)
          return gt?.registration ? teamDisplayName(gt.registration, true) : '—'
        }
        const krogi = krogiTekem(rrMatches)
        const vpisanih = rrMatches.filter(m => m.score_a != null && m.score_b != null).length
        // Žreb je zastarel, kadar ekipe v njem niso natanko potrjene prijave.
        const vZrebu = new Set(ekipe.map(e => e.registration_id))
        const potrjeneIds = new Set(confirmed.map(r => r.id))
        const nisoVZrebu = ekipe.length > 0 ? confirmed.filter(r => !vZrebu.has(r.id)) : []
        const nisoPotrjene = ekipe.filter(e => !potrjeneIds.has(e.registration_id))
        const imePrijave = (r?: TournamentRegistration) => r ? teamDisplayName(r, true) : 'Neznano'
        // Ročni vnos: številka ali null po vrstnem redu potrjenih prijav. Kar
        // izbirnik ne more pokazati (zunaj 1..N, npr. po zavrnjeni prijavi),
        // šteje kot nevpisano — sicer bi bilo polje videti prazno, preverba pa
        // bi javila »vpisano 5«.
        const rocneStevilke = confirmed.map(r => {
          const st = Number(rrStevilke[r.id])
          return Number.isInteger(st) && st >= 1 && st <= n ? st : null
        })
        const napakaVnosa = rrNacin === 'rocno' ? preveriRocniZreb(rocneStevilke) : null
        const izberiNacin = (nacin: 'nakljucno' | 'rocno') => {
          // Ob VSAKEM preklopu na ročni vnos predizpolni številke trenutnega
          // žreba. Samo ob prvem preklopu bi po novem naključnem žrebu obrazec
          // kazal številke prejšnjega — in popravek dveh zamenjanih listkov bi
          // tiho zapisal stari žreb.
          if (nacin === 'rocno' && rrNacin !== 'rocno') {
            setRrStevilke(Object.fromEntries(ekipe
              .filter(e => potrjeneIds.has(e.registration_id) && e.seed <= n)
              .map(e => [e.registration_id, String(e.seed)])))
          }
          setRrNacin(nacin)
        }
        return (
          <div>
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-6">
              <p className="text-sm font-semibold text-blue-800 mb-2">
                Vsak z vsakim — {sklanjaj(n, isPair ? POTRJENI_PARI : POTRJENI_TEKMOVALCI)}
              </p>
              <p className="text-xs text-blue-700 mb-3">
                Vsak igra z vsakim enkrat
                {!napakaStevila && <> ({sklanjaj((n * (n - 1)) / 2, TEKME)} v {n % 2 === 0 ? n - 1 : n} krogih{n % 2 === 1 ? ', v vsakem krogu eden počiva' : ''})</>}.
                {!napakaStevila && <> Žreb dodeli številke 1–{n} — naključno v aplikaciji ali ročno iz žreba z listki; razpored je Bergerjev kot pri ligah.</>}
                Ob enakih točkah odločijo medsebojne tekme, medsebojna razlika in skupna razlika.
              </p>
              {napakaStevila && (
                <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3">⚠️ {napakaStevila}</p>
              )}
              {(nisoVZrebu.length > 0 || nisoPotrjene.length > 0) && (
                <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-3">
                  ⚠️ Žreb se ne ujema več s potrjenimi prijavami
                  {nisoVZrebu.length > 0 && <> — niso v žrebu: {nisoVZrebu.map(r => imePrijave(r)).join(', ')}</>}
                  {nisoPotrjene.length > 0 && <>{nisoVZrebu.length > 0 ? ';' : ' —'} v žrebu, a niso potrjeni: {nisoPotrjene.map(e => imePrijave(e.registration)).join(', ')}</>}
                  . Ponovi žreb.
                </p>
              )}
              {!napakaStevila && (
                <div className="flex items-center gap-2 mb-3 flex-wrap">
                  <span className="text-xs text-blue-700 font-medium">Način žreba:</span>
                  {([['nakljucno', 'Naključni (aplikacija)'], ['rocno', 'Ročni vnos (žreb z listki)']] as const).map(([m, label]) => (
                    <button key={m} onClick={() => izberiNacin(m)}
                      className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${rrNacin === m
                        ? 'bg-bocce-green text-white border-bocce-green'
                        : 'bg-white text-gray-600 border-blue-300 hover:bg-blue-50'}`}>
                      {label}
                    </button>
                  ))}
                </div>
              )}
              {rrNacin === 'rocno' && !napakaStevila && (
                <div className="bg-white border border-blue-200 rounded-lg p-3 mb-3 space-y-1.5">
                  <p className="text-xs text-gray-600 mb-1">
                    Vsak {isPair ? 'par' : 'tekmovalec'} izžreba listek s številko 1–{n}. Izberi izžrebano številko pri vsakem.
                  </p>
                  {confirmed.map(r => (
                    <label key={r.id} className="flex items-center gap-2 text-sm">
                      <select value={rrStevilke[r.id] ?? ''} disabled={drawLoading}
                        onChange={e => setRrStevilke(prev => ({ ...prev, [r.id]: e.target.value }))}
                        className="w-16 border border-gray-300 rounded-lg px-2 py-1 text-sm text-center bg-white focus:ring-2 focus:ring-bocce-green outline-none">
                        <option value="">–</option>
                        {Array.from({ length: n }, (_, i) => i + 1).map(st => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                      <span className="text-gray-700">{teamDisplayName(r, true)}</span>
                    </label>
                  ))}
                  {napakaVnosa && <p className="text-xs text-amber-700 pt-1">⚠️ {napakaVnosa}</p>}
                </div>
              )}
              <button
                onClick={() => rrNacin === 'rocno'
                  ? handleDrawVsakZVsakim(Object.fromEntries(confirmed.map((r, i) => [r.id, rocneStevilke[i]])))
                  : handleDrawVsakZVsakim()}
                disabled={drawLoading || !!napakaStevila || !!napakaVnosa}
                className="bg-bocce-green text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-bocce-green-light transition-colors disabled:opacity-50">
                {drawLoading ? 'Shranjujem...'
                  : rrNacin === 'rocno'
                    ? (groups.length > 0 ? '↺ Shrani nove številke in razpored' : 'Shrani številke in ustvari razpored')
                    : (groups.length > 0 ? '↺ Ponovi žreb' : 'Naredi žreb')}
              </button>
              <p className="text-xs text-gray-500 mt-3">
                Rezultate vnašaj na <Link to={`${tournament.kind === 'championship' ? '/prvenstva' : '/turnirji'}/${id}`} className="text-bocce-green hover:underline">javni strani</Link>
                {tournament.kind === 'championship'
                  ? '; lestvica se sproti računa, končni vrstni red se po zadnji tekmi zapiše sam.'
                  : '; lestvica se sproti računa.'}
                {vpisanih > 0 && ` Vpisanih izidov: ${vpisanih} od ${rrMatches.length}.`}
              </p>
            </div>

            {ekipe.length > 0 && (
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="bg-white border border-gray-200 rounded-xl p-4">
                  <h3 className="font-semibold text-bocce-green mb-3">Žrebane številke</h3>
                  <div className="space-y-1">
                    {ekipe.map(gt => (
                      <div key={gt.id} className="flex items-center gap-2 text-sm">
                        <span className="w-5 h-5 rounded-full bg-bocce-green/10 text-bocce-green text-xs font-bold flex items-center justify-center flex-shrink-0">
                          {gt.seed}
                        </span>
                        <span className="text-gray-700">{gt.registration ? teamDisplayName(gt.registration, true) : 'Neznano'}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="bg-white border border-gray-200 rounded-xl p-4">
                  <h3 className="font-semibold text-bocce-green mb-3">Razpored</h3>
                  {(krogi ?? [{ krog: 0, tekme: rrMatches }]).map(k => (
                    <div key={k.krog} className="mb-3 last:mb-0">
                      {k.krog > 0 && <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">{k.krog}. krog</p>}
                      {k.tekme.map(m => (
                        <div key={m.id} className="flex items-center gap-2 text-sm py-0.5">
                          <span className="w-6 text-xs text-gray-400 text-right">{m.match_number}.</span>
                          <span className="flex-1 text-right truncate text-gray-700">{imeEkipe(m.team_a_id)}</span>
                          <span className="font-mono text-xs text-gray-500 px-1">{m.score_a ?? '–'} : {m.score_b ?? '–'}</span>
                          <span className="flex-1 truncate text-gray-700">{imeEkipe(m.team_b_id)}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )
      })()}
      {tab === 'draw' && tournament.format === 'knockout' && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6">
          <p className="text-sm font-semibold text-amber-800 mb-2">
            Direktni izločilni sistem — {registrations.filter(r => r.status === 'confirmed').length} potrjenih ekip
          </p>
          <p className="text-xs text-amber-700 mb-3">
            Nosilci se določijo po rang lestvici (dvojice po vsoti točk para). Najboljši dobijo proste (bye), če število ni potenca 2.
          </p>
          <button onClick={handleKnockoutDraw} disabled={drawLoading}
            className="bg-bocce-green text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-bocce-green-light transition-colors disabled:opacity-50">
            {drawLoading ? 'Žrebam...' : groups.length > 0 ? '↺ Ponovi izločilni žreb' : 'Naredi izločilni žreb'}
          </button>
          <p className="text-xs text-gray-500 mt-3">
            Rezultate vnašaj na <Link to={`${tournament.kind === 'championship' ? '/prvenstva' : '/turnirji'}/${id}`} className="text-bocce-green hover:underline">javni strani</Link>; krogi napredujejo samodejno.
          </p>
        </div>
      )}
      {tab === 'draw' && tournament.format !== 'knockout' && tournament.format !== 'round_robin' && (
        <div>
          {/* Distribution preview */}
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-6">
            <p className="text-sm font-semibold text-blue-800 mb-2">
              {confirmed.length} potrjenih parov → {dist.totalGroups} skupin
            </p>
            <div className="flex flex-wrap gap-2 mb-3">
              {dist.groups5 > 0 && (
                <span className="text-xs px-2 py-1 rounded-full bg-bocce-green text-white font-medium">
                  {dist.groups5}× skupina po 5 → direktno v {stageLabel(dist.directStage)}
                </span>
              )}
              {dist.groups4 > 0 && (
                <span className="text-xs px-2 py-1 rounded-full bg-blue-200 text-blue-800 font-medium">
                  {dist.groups4}× skupina po 4 → direktno v {stageLabel(dist.directStage)}
                </span>
              )}
              {dist.groups3 > 0 && dist.extraStage && (
                <span className="text-xs px-2 py-1 rounded-full bg-amber-200 text-amber-800 font-medium">
                  {dist.groups3}× skupina po 3 → {stageLabel(dist.extraStage)} → {stageLabel(dist.directStage)}
                </span>
              )}
              {dist.groups3 > 0 && !dist.extraStage && (
                <span className="text-xs px-2 py-1 rounded-full bg-amber-200 text-amber-800 font-medium">
                  {dist.groups3}× skupina po 3 → direktno v {stageLabel(dist.directStage)}
                </span>
              )}
            </div>
            {!dist.isValid && (
              <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3">
                ⚠️ {confirmed.length} parov ne sede v {dist.totalGroups} skupin — vsaka skupina mora imeti 3–5 ekip
                (za {dist.totalGroups} skupin: {3 * dist.totalGroups}–{5 * dist.totalGroups} parov). Spremeni število skupin.
              </p>
            )}
            <div className="flex items-center gap-3 mb-3">
              <label className="text-xs text-blue-700 font-medium">Število skupin:</label>
              <input
                type="number" min="1" max={confirmed.length}
                placeholder={String(dist.totalGroups)}
                value={manualGroups}
                onChange={e => setManualGroups(e.target.value === '' ? '' : Math.max(1, parseInt(e.target.value) || 1))}
                className="w-20 border border-blue-300 rounded-lg px-2 py-1 text-sm text-center bg-white focus:ring-2 focus:ring-bocce-green outline-none"
              />
              {manualGroups !== '' && (
                <button onClick={() => setManualGroups('')} className="text-xs text-blue-600 hover:underline">
                  Ponastavi
                </button>
              )}
            </div>
            {/* Način žreba: naključni ali nosilni po rang lestvici */}
            <div className="flex items-center gap-2 mb-3">
              <span className="text-xs text-blue-700 font-medium">Način žreba:</span>
              {([['random', 'Naključni'], ['seeded', 'Nosilni (rang lestvica)']] as const).map(([m, label]) => (
                <button key={m} onClick={() => setDrawMethod(m)}
                  className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${drawMethod === m
                    ? 'bg-bocce-green text-white border-bocce-green'
                    : 'bg-white text-gray-600 border-blue-300 hover:bg-blue-50'}`}>
                  {label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={handleDraw} disabled={drawLoading || confirmed.length === 0 || !dist.isValid || (drawMethod === 'seeded' && rangLoading)}
                className="bg-bocce-green text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-bocce-green-light transition-colors disabled:opacity-50">
                {drawLoading ? 'Žrebam...' : drawMethod === 'seeded' && rangLoading ? 'Nalagam rang…' : groups.length > 0 ? '↺ Ponovi žreb' : 'Naredi žreb'}
              </button>
              <Link to={`/admin/turnir/${id}/zreb`}
                className="border border-bocce-green text-bocce-green px-4 py-2 rounded-lg text-sm font-medium hover:bg-bocce-green/5 transition-colors">
                🎱 Žreb v živo (bobni, par po par)
              </Link>
            </div>
          </div>

          {/* Nosilci (bobni) — pregled + ročni rang tujih igralcev */}
          {drawMethod === 'seeded' && (
            <div className="bg-white border border-gray-200 rounded-xl p-4 mb-6">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-semibold text-gray-700">Nosilci po rang lestvici (bobni)</p>
                {rangLoading && <span className="text-xs text-gray-400 italic">nalagam rang…</span>}
                {!rangLoading && rangByPlayer === null && (
                  <button onClick={ensureRang} className="text-xs text-red-600 underline">
                    Rang ni naložen — vrednosti niso prave. Poskusi znova
                  </button>
                )}
              </div>
              <p className="text-xs text-gray-500 mb-3">
                Nosilna vrednost = {isPair ? 'vsota rang točk para' : 'rang točke igralca'}. Bobnov je {dist.groups5 > 0 ? 5 : dist.groups4 > 0 ? 4 : 3}
                {' '}(največ ekip v skupini). Za tuje/neuvrščene igralce (⚠) vpiši rang točke; vrednost se shrani in prepiše izračun.
                {tournament.category === 'mixed' && ' Pri Mix prvenstvu štejejo točke moškega iz lestvice Moški, točke ženske iz lestvice Ženske (po spolu v profilu).'}
              </p>
              {(() => {
                // Bobni: velikosti skupin urejene 5→4→3; meje bobnov kumulativno po nivojih.
                const gsizes = [
                  ...Array(dist.groups5).fill(5), ...Array(dist.groups4).fill(4), ...Array(dist.groups3).fill(3),
                ] as number[]
                const maxSize = gsizes.reduce((m, s) => Math.max(m, s), 0)
                const potBounds: number[] = []  // kumulativna zgornja meja indeksa za vsak boben
                let acc = 0
                for (let lvl = 0; lvl < maxSize; lvl++) { acc += gsizes.filter(s => s > lvl).length; potBounds.push(acc) }
                const potOf = (i: number) => { for (let p = 0; p < potBounds.length; p++) if (i < potBounds[p]) return p + 1; return potBounds.length }
                const ranked = confirmed
                  .map(r => ({ r, s: teamSeed(r) }))
                  .sort((a, b) => b.s.value - a.s.value || a.r.id.localeCompare(b.r.id))
                return (
                  <div className="space-y-1 max-h-[420px] overflow-y-auto">
                    {ranked.map(({ r, s }, i) => (
                      <div key={r.id} className="flex items-center gap-2 text-sm border-b border-gray-50 py-0.5">
                        <span className="w-6 text-xs text-gray-400 text-right">{i + 1}.</span>
                        <span className="w-14 text-[10px] px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-center flex-shrink-0">Boben {potOf(i)}</span>
                        <span className="flex-1 min-w-0 truncate text-gray-700">
                          {teamDisplayName(r)}{s.needsManual && !s.manual && <span className="ml-1 text-amber-500" title={tournament.category === 'mixed' ? 'Tuji/neuvrščen igralec ali brez vpisanega spola — vpiši rang' : 'Tuji/neuvrščen igralec — vpiši rang'}>⚠</span>}
                        </span>
                        <input
                          type="number" step="any"
                          defaultValue={r.seed_points ?? ''}
                          placeholder={s.manual ? '' : String(s.value)}
                          onBlur={e => { if (e.target.value !== String(r.seed_points ?? '')) saveSeedPoints(r.id, e.target.value) }}
                          title="Ročna nosilna vrednost (prazno = izračun iz rang lestvice)"
                          className={`w-24 border rounded px-2 py-1 text-xs text-right bg-white ${s.manual ? 'border-bocce-green' : s.needsManual ? 'border-amber-300' : 'border-gray-200'}`}
                        />
                      </div>
                    ))}
                  </div>
                )
              })()}
            </div>
          )}

          {swapSourceId && (
            <div className="mb-4 px-4 py-2 bg-amber-50 border border-amber-300 rounded-lg text-sm text-amber-800 flex items-center justify-between">
              <span>✋ Klikni ekipo v drugi skupini za zamenjavo</span>
              <button onClick={() => setSwapSourceId(null)} className="text-xs text-amber-600 hover:underline">Prekliči</button>
            </div>
          )}

          {groups.length > 0 && (
            <div className="grid sm:grid-cols-2 gap-4">
              {groups.map(g => {
                const gTeams = groupTeams.filter(gt => gt.group_id === g.id).sort((a, b) => a.seed - b.seed)
                const size = g.group_size ?? 4
                const isExtra = size === 3
                return (
                  <div key={g.id} className={`bg-white border rounded-xl p-4 ${isExtra ? 'border-amber-200' : 'border-gray-200'}`}>
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="font-semibold text-bocce-green">Skupina {g.group_number}</h3>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        isExtra ? 'bg-amber-100 text-amber-700' : 'bg-blue-50 text-blue-700'
                      }`}>
                        {size} ekipe{isExtra && koDist.extraStage ? ` · ${stageLabel(koDist.extraStage)}` : ' · direktno'}
                      </span>
                    </div>
                    <div className="space-y-1">
                      {gTeams.map(gt => {
                        const isSource = swapSourceId === gt.id
                        const isSwappable = swapSourceId !== null && swapSourceId !== gt.id
                        return (
                          <div key={gt.id}
                            onClick={() => handleSwap(gt.id)}
                            className={`flex items-center gap-2 text-sm rounded-lg px-1 py-0.5 cursor-pointer transition-colors
                              ${isSource ? 'bg-amber-100 ring-2 ring-amber-400' : ''}
                              ${isSwappable ? 'hover:bg-bocce-green/10' : 'hover:bg-gray-50'}`}>
                            <span className="w-5 h-5 rounded-full bg-bocce-green/10 text-bocce-green text-xs font-bold flex items-center justify-center flex-shrink-0">
                              {gt.seed}
                            </span>
                            <span className="text-gray-700">
                              {gt.registration ? teamDisplayName(gt.registration) : 'Neznano'}
                            </span>
                            {isSource && <span className="ml-auto text-xs text-amber-600">↕</span>}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Knockout tab */}
      {tab === 'knockout' && (
        <div>
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6 space-y-3">
            <p className="text-sm text-amber-800 font-medium">Izločilni del</p>
            {koDist.extraStage ? (
              <>
                <p className="text-xs text-amber-700">
                  Skupini po 4/5 → direktno v <strong>{stageLabel(koDist.directStage)}</strong> ·
                  Skupini po 3 → najprej <strong>{stageLabel(koDist.extraStage)}</strong>, nato {stageLabel(koDist.directStage)}
                </p>
                {koPreEditable ? (
                  <>
                    <div className="flex flex-wrap gap-2">
                      {([['auto', 'Samodejno (nosilci)'], ['manual', 'Ročno']] as const).map(([m, label]) => (
                        <button key={m} onClick={() => setKoExtraMethod(m)}
                          className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${koExtraMethod === m
                            ? 'bg-bocce-green text-white border-bocce-green'
                            : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'}`}>
                          {label}
                        </button>
                      ))}
                    </div>
                    {koExtraMethod === 'manual' && (() => {
                      const directOpts = splitQualifiers(koQualifiers).direct
                      const extraOpts = splitQualifiers(koQualifiers).extra
                      return (
                        <div className="space-y-1.5 bg-white rounded-lg p-3 border border-amber-100">
                          <p className="text-xs text-gray-500">
                            Vsaka vrstica = ena tekma <strong>{stageLabel(koDist.directStage)}</strong>: direktna ekipa (bye) proti
                            zmagovalcu predtekme <strong>{stageLabel(koDist.extraStage)}</strong>. Vsaka ekipa natanko enkrat.
                          </p>
                          {koPreSlots.map((slot, si) => {
                            const setSlot = (patch: Partial<KoPreSlot>) =>
                              setKoPreSlots(prev => prev.map((s, i) => (i === si ? { ...s, ...patch } : s)))
                            return (
                              <div key={si} className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs text-gray-400 w-5">{si + 1}.</span>
                                <select value={slot.direct} onChange={e => setSlot({ direct: e.target.value })}
                                  className="flex-1 min-w-[120px] border border-gray-300 rounded px-1.5 py-1 text-xs bg-white">
                                  <option value="">— direktna —</option>
                                  {directOpts.map(q => <option key={q.teamId} value={q.teamId}>{q.label}</option>)}
                                </select>
                                <span className="text-xs text-gray-400">vs predtekma</span>
                                <select value={slot.extraA} onChange={e => setSlot({ extraA: e.target.value })}
                                  className="flex-1 min-w-[120px] border border-gray-300 rounded px-1.5 py-1 text-xs bg-white">
                                  <option value="">—</option>
                                  {extraOpts.map(q => <option key={q.teamId} value={q.teamId}>{q.label}</option>)}
                                </select>
                                <span className="text-xs text-gray-400">–</span>
                                <select value={slot.extraB} onChange={e => setSlot({ extraB: e.target.value })}
                                  className="flex-1 min-w-[120px] border border-gray-300 rounded px-1.5 py-1 text-xs bg-white">
                                  <option value="">—</option>
                                  {extraOpts.map(q => <option key={q.teamId} value={q.teamId}>{q.label}</option>)}
                                </select>
                              </div>
                            )
                          })}
                        </div>
                      )
                    })()}
                  </>
                ) : (
                  <p className="text-xs text-amber-700">(dodatni krog — samodejni razpored)</p>
                )}
              </>
            ) : (
              <>
                <p className="text-xs text-amber-700">
                  Vse skupini → direktno v <strong>{stageLabel(koDist.directStage)}</strong> · napredovalcev: <strong>{koQualifiers.length}</strong>
                </p>
                {/* Način sestave parov */}
                <div className="flex flex-wrap gap-2">
                  {([['auto', 'Samodejno (križanje)'], ['draw', 'Žreb (naključno)'], ['manual', 'Ročno']] as const).map(([m, label]) => (
                    <button key={m} onClick={() => setKoMethod(m)}
                      className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${koMethod === m
                        ? 'bg-bocce-green text-white border-bocce-green'
                        : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'}`}>
                      {label}
                    </button>
                  ))}
                </div>
                {/* Ročni urejevalnik parov */}
                {koMethod === 'manual' && (
                  koQualifiers.length >= 2 && (koQualifiers.length & (koQualifiers.length - 1)) === 0 ? (
                    <div className="space-y-1.5 bg-white rounded-lg p-3 border border-amber-100">
                      <p className="text-xs text-gray-500">Sestavi pare prvega kroga (vsaka ekipa enkrat):</p>
                      {koPairs.map((pair, pi) => (
                        <div key={pi} className="flex items-center gap-1.5">
                          <span className="text-xs text-gray-400 w-5">{pi + 1}.</span>
                          <select value={pair[0]}
                            onChange={e => setKoPairs(prev => { const cp = prev.map(p => [...p] as [string, string]); cp[pi][0] = e.target.value; return cp })}
                            className="flex-1 min-w-0 border border-gray-300 rounded px-2 py-1 text-xs bg-white">
                            <option value="">—</option>
                            {koQualifiers.map(q => <option key={q.teamId} value={q.teamId}>{q.label}</option>)}
                          </select>
                          <span className="text-xs text-gray-400">–</span>
                          <select value={pair[1]}
                            onChange={e => setKoPairs(prev => { const cp = prev.map(p => [...p] as [string, string]); cp[pi][1] = e.target.value; return cp })}
                            className="flex-1 min-w-0 border border-gray-300 rounded px-2 py-1 text-xs bg-white">
                            <option value="">—</option>
                            {koQualifiers.map(q => <option key={q.teamId} value={q.teamId}>{q.label}</option>)}
                          </select>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-red-600">
                      Za ročni razpored morajo biti vpisani vsi rezultati skupin — napredovalcev mora biti potenca 2 (trenutno {koQualifiers.length}).
                    </p>
                  )
                )}
              </>
            )}
            <label className="flex items-center gap-2 text-xs text-amber-800 cursor-pointer">
              <input type="checkbox" checked={koThirdPlace}
                onChange={e => setKoThirdPlace(e.target.checked)}
                className="rounded border-gray-300" />
              Igraj tekmo za 3. mesto
            </label>
            <div>
              <button onClick={generateKnockout}
                className="bg-bocce-gold text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-bocce-gold-light transition-colors">
                Ustvari izločilni del
              </button>
              <p className="text-[11px] text-amber-700 mt-2">
                ⚠️ Ponovno ustvarjanje pobriše obstoječe izločilne tekme in njihove rezultate.
              </p>
            </div>
          </div>

          {/* Zamenjava parov v PRVEM izločilnem krogu (klik–klik), brez ponovnega ustvarjanja */}
          {(() => {
            const firstStage = koPresentStages()[0]
            const rows = firstStage
              ? koMatches.filter(m => m.stage === firstStage && !m.is_bye).sort((a, b) => a.match_number - b.match_number)
              : []
            if (rows.length < 1) return null
            const chip = (m: KoMatchRow, s: 'a' | 'b') => {
              const teamId = s === 'a' ? m.team_a_id : m.team_b_id
              const selected = koSwapSource?.matchId === m.id && koSwapSource?.slot === s
              const selecting = koSwapSource !== null && !selected
              const locked = !teamId || !!m.winner_id
              return (
                <button disabled={locked} onClick={() => koSwapFirstRound(m.id, s)}
                  className={`flex-1 min-w-0 truncate text-left text-xs px-2 py-1 rounded border transition-colors ${
                    selected ? 'bg-amber-100 border-amber-400 ring-1 ring-amber-400'
                    : selecting ? 'bg-white border-gray-300 hover:bg-bocce-green/10'
                    : 'bg-white border-gray-200 hover:bg-gray-50'} ${locked ? 'opacity-50 cursor-default' : ''}`}>
                  {koTeamName(teamId)}
                </button>
              )
            }
            const srcM = koSwapSource ? koMatches.find(m => m.id === koSwapSource.matchId) : undefined
            const srcTeamId = srcM ? (koSwapSource!.slot === 'a' ? srcM.team_a_id : srcM.team_b_id) : null
            return (
              <div className="bg-white border border-gray-200 rounded-xl p-4 mb-6">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-sm font-semibold text-gray-700">Uredi pare {stageLabel(firstStage)}</p>
                  {koSwapSource && <button onClick={() => setKoSwapSource(null)} className="text-xs text-amber-600 hover:underline">Prekliči izbor</button>}
                </div>
                <p className="text-xs text-gray-500 mb-3">
                  Klikni ekipo, nato drugo — zamenjata se. Deluje le na neodigranih tekmah; naslednjih krogov to ne spremeni.
                </p>
                <div className="grid sm:grid-cols-2 gap-x-4 gap-y-1.5">
                  {rows.map(m => (
                    <div key={m.id} className="flex items-center gap-1.5">
                      <span className="text-[10px] text-gray-400 w-6 flex-shrink-0">T{m.match_number}</span>
                      {chip(m, 'a')}
                      <span className="text-xs text-gray-400">–</span>
                      {chip(m, 'b')}
                    </div>
                  ))}
                </div>
                {koSwapSource && (
                  <p className="text-[11px] text-amber-600 mt-2">✋ Izbrana: {koTeamName(srcTeamId)} — klikni drugo ekipo za zamenjavo.</p>
                )}
              </div>
            )
          })()}

          {/* Tekma za 3. mesto — dodaj/odstrani na obstoječi mreži */}
          {koMatches.some(m => m.stage === 'sf') && (
            <div className="bg-white border border-gray-200 rounded-xl p-4 mb-6 flex items-center justify-between gap-3 flex-wrap">
              <div>
                <p className="text-sm font-semibold text-gray-700">Tekma za 3. mesto</p>
                <p className="text-xs text-gray-500">
                  {koMatches.some(m => m.stage === 'third_place')
                    ? 'Trenutno se igra. Če je ne igrate, jo odstranite — polfinalna poraženca si delita 3. mesto.'
                    : 'Trenutno se NE igra. Polfinalna poraženca si delita 3. mesto.'}
                </p>
              </div>
              <button onClick={toggleThirdPlace}
                className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${koMatches.some(m => m.stage === 'third_place')
                  ? 'bg-white text-red-600 border-red-200 hover:bg-red-50'
                  : 'bg-bocce-green text-white border-bocce-green hover:bg-bocce-green-light'}`}>
                {koMatches.some(m => m.stage === 'third_place') ? 'Odstrani tekmo za 3. mesto' : 'Dodaj tekmo za 3. mesto'}
              </button>
            </div>
          )}

          {/* Ponovni žreb kasnejših krogov (četrtfinale, polfinale …) */}
          {redrawableRounds().length > 0 && (
            <div className="bg-white border border-gray-200 rounded-xl p-4 mb-6 space-y-4">
              <p className="text-sm font-semibold text-gray-700">Ponovni žreb kroga</p>
              {redrawableRounds().map(r => {
                const method = koRoundMethod[r.stage] ?? 'auto'
                return (
                  <div key={r.stage} className="border-b border-gray-100 pb-3 last:border-0 last:pb-0">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-gray-700">{stageLabel(r.stage)}</span>
                      {!r.feederComplete && <span className="text-xs text-gray-400 italic">prejšnji krog ni dokončan</span>}
                    </div>
                    {r.feederComplete && (
                      <>
                        <div className="flex flex-wrap gap-2 mb-2">
                          {([['auto', 'Samodejno'], ['draw', 'Žreb'], ['manual', 'Ročno']] as const).map(([m, label]) => (
                            <button key={m}
                              onClick={() => {
                                setKoRoundMethod(prev => ({ ...prev, [r.stage]: m }))
                                if (m === 'manual') {
                                  const ids = r.advancing.map(a => a.teamId)
                                  const p: Array<[string, string]> = []
                                  for (let i = 0; i < ids.length; i += 2) p.push([ids[i], ids[i + 1] ?? ''])
                                  setKoRoundPairs(prev => ({ ...prev, [r.stage]: p }))
                                }
                              }}
                              className={`text-xs px-3 py-1 rounded-lg border transition-colors ${method === m
                                ? 'bg-bocce-green text-white border-bocce-green'
                                : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'}`}>
                              {label}
                            </button>
                          ))}
                        </div>
                        {method === 'manual' && (
                          <div className="space-y-1.5 mb-2">
                            {(koRoundPairs[r.stage] ?? []).map((pair, pi) => (
                              <div key={pi} className="flex items-center gap-1.5">
                                <span className="text-xs text-gray-400 w-5">{pi + 1}.</span>
                                <select value={pair[0]}
                                  onChange={e => setKoRoundPairs(prev => { const arr = (prev[r.stage] ?? []).map(x => [...x] as [string, string]); arr[pi][0] = e.target.value; return { ...prev, [r.stage]: arr } })}
                                  className="flex-1 min-w-0 border border-gray-300 rounded px-2 py-1 text-xs bg-white">
                                  <option value="">—</option>
                                  {r.advancing.map(a => <option key={a.teamId} value={a.teamId}>{a.label}</option>)}
                                </select>
                                <span className="text-xs text-gray-400">–</span>
                                <select value={pair[1]}
                                  onChange={e => setKoRoundPairs(prev => { const arr = (prev[r.stage] ?? []).map(x => [...x] as [string, string]); arr[pi][1] = e.target.value; return { ...prev, [r.stage]: arr } })}
                                  className="flex-1 min-w-0 border border-gray-300 rounded px-2 py-1 text-xs bg-white">
                                  <option value="">—</option>
                                  {r.advancing.map(a => <option key={a.teamId} value={a.teamId}>{a.label}</option>)}
                                </select>
                              </div>
                            ))}
                          </div>
                        )}
                        <button onClick={() => redrawRound(r.stage)}
                          className="text-xs bg-bocce-gold text-white px-3 py-1.5 rounded-lg hover:bg-bocce-gold-light transition-colors">
                          Sestavi krog
                        </button>
                      </>
                    )}
                  </div>
                )
              })}
              <p className="text-[11px] text-gray-500">Sestava kroga pobriše rezultate tega in vseh naslednjih krogov.</p>
            </div>
          )}

          <p className="text-sm text-gray-500 italic">
            Za vnos rezultatov pojdi na <Link to={`/turnirji/${id}`} className="text-bocce-green hover:underline">javno stran turnirja</Link>.
          </p>
        </div>
      )}
    </div>
  )
}
