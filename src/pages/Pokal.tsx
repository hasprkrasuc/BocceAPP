import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../supabase'
import { useAuth } from '../contexts/AuthContext'
import KlubskiGrb from '../components/KlubskiGrb'
import WhistleIcon from '../components/WhistleIcon'
import { formatMatchDateTime } from '../lib/matchDate'
import {
  pokalniPajek, pokalniDomacin, rangLige, RANG_NEZNAN, velikostPajka, oznakeKrogov,
  imaTekmoZaTretje,
  type PokalEkipa, type PokalIzid,
} from '../engines/pokal'
import { zapisnikJePrazen, type Zapisnik } from '../engines/zapisnikPrazen'
import {
  superPokalDomacin, superPokalKrogi, preveriSuperPokal,
  MESTO_PRVAKA, MESTO_NASPROTNIKA,
} from '../engines/superPokal'

/**
 * POKAL BZS — izločilno tekmovanje klubskih ekip.
 *
 * Pajek se ne bere iz baze, ampak izračuna: `league_teams.draw_number` je
 * žrebana številka in hkrati mesto v pajku, `league_fixtures` pa povedo, kdo
 * je katero tekmo dobil. Glej `src/engines/pokal.ts`.
 *
 * Pokalov je več in so LOČENA tekmovanja: moški in članice imata vsak svojo
 * sezono, svoj žreb, svojo velikost pajka in svoje discipline. Stran zato ne
 * bere ene same sezone, ampak vse in med njimi preklaplja — nič se ne meša.
 */

interface Ekipa {
  id: string
  club_name: string
  draw_number: number | null
  club_id: string | null
  club: { logo_url: string | null } | null
}

interface Sezona {
  id: string
  name: string
  status: string
  category: string | null
  /** 'pokal' ali 'super_pokal'; od tega je odvisno pravilo o domačinu. */
  format: string | null
}

interface Tekma {
  id: string
  round_number: number
  home_team_id: string
  away_team_id: string
  home_score: number | null
  away_score: number | null
  status: string
  scheduled_date: string | null
  /** Kraj tekme (balinišče). */
  venue: string | null
  /** Glavni sodnik; ime se dobere ločeno, enako kot pri ligaškem razporedu. */
  chief_judge_id: string | null
  sodnik?: string | null
}

export default function Pokal() {
  const { isAdmin } = useAuth()
  const [sezone, setSezone] = useState<Sezona[]>([])
  const [izbranaId, setIzbranaId] = useState<string | null>(null)
  const [ekipe, setEkipe] = useState<Ekipa[]>([])
  const [tekme, setTekme] = useState<Tekma[]>([])
  /** Rang kluba (club_id → 1..4) iz članskih lig tekoče sezone. */
  const [rangKluba, setRangKluba] = useState<Map<string, number>>(new Map())
  const [nalagam, setNalagam] = useState(true)
  const [napaka, setNapaka] = useState('')
  const [delam, setDelam] = useState('')

  useEffect(() => { naloziSezone() }, [])
  useEffect(() => { if (izbranaId) nalozi(izbranaId) }, [izbranaId])

  /** Vse pokalne sezone, ki niso osnutek — vsaka je svoje tekmovanje. */
  async function naloziSezone() {
    setNalagam(true); setNapaka('')
    try {
      const { data, error } = await supabase
        .from('league_seasons').select('id, name, status, category, format')
        .in('format', ['pokal', 'super_pokal']).neq('status', 'draft')
        .order('year', { ascending: false }).order('name')
      if (error) throw error
      const vse = (data ?? []) as Sezona[]
      setSezone(vse)
      setIzbranaId(prej => prej ?? vse[0]?.id ?? null)
      if (!vse.length) setNalagam(false)
    } catch (err) {
      setNapaka(err instanceof Error ? err.message : String(err))
      setNalagam(false)
    }
  }

  async function nalozi(sezonaId: string) {
    setNalagam(true); setNapaka('')
    try {
      const s = { id: sezonaId }

      const [{ data: e, error: eErr }, { data: t, error: tErr }, { data: cl, error: clErr }] = await Promise.all([
        supabase.from('league_teams')
          .select('id, club_name, draw_number, club_id, club:clubs(logo_url)')
          .eq('season_id', s.id).order('draw_number'),
        supabase.from('league_fixtures')
          .select('id, round_number, home_team_id, away_team_id, home_score, away_score, status, scheduled_date, venue, chief_judge_id')
          .eq('season_id', s.id).order('round_number'),
        // Vsa članstva klubov v nezaključenih sezonah — iz njih se izpelje rang
        // (Super liga 1 … OBZ 4) za pravilo, da je nižje rangirani domačin.
        supabase.from('league_teams')
          .select('club_id, season:league_seasons(tier, category, status, format)')
          .not('club_id', 'is', null),
      ])
      // Napake ne požiramo: prazen pajek je videti kot "tekmovanja ni".
      if (eErr) throw eErr
      if (tErr) throw tErr
      if (clErr) throw clErr
      setEkipe((e ?? []) as unknown as Ekipa[])

      /*
        Imena glavnih sodnikov dobimo z ločeno poizvedbo in ne z vgnezdenim
        embedom — enako kot ligaški razpored. Embed prek `users` zahteva ime
        tujega ključa, ker od `league_fixtures` do `users` vodi več poti, in
        se ob vsaki novi vezi tiho zlomi s 300 Multiple Choices.
      */
      const surove = (t ?? []) as Tekma[]
      const sodnikiIds = [...new Set(surove.map(x => x.chief_judge_id).filter(Boolean))] as string[]
      let imena: Record<string, string | null> = {}
      if (sodnikiIds.length) {
        const { data: su, error: suErr } = await supabase
          .from('users').select('id, full_name').in('id', sodnikiIds)
        // Napake ne požiramo, a tudi tekem zaradi nje ne skrijemo: brez imena
        // sodnika je pajek še vedno uporaben.
        if (suErr) setNapaka(`Imen sodnikov ni bilo mogoče prebrati: ${suErr.message}`)
        imena = Object.fromEntries((su ?? []).map((u: { id: string; full_name: string | null }) => [u.id, u.full_name]))
      }
      setTekme(surove.map(x => ({
        ...x,
        sodnik: x.chief_judge_id ? imena[x.chief_judge_id] ?? null : null,
      })))

      const rang = new Map<string, number>()
      for (const row of (cl ?? []) as unknown as Array<{ club_id: string; season: { tier: string | null; category: string | null; status: string; format: string | null } | null }>) {
        const sez = row.season
        if (!sez || sez.status === 'completed' || sez.format === 'pokal') continue
        const r = rangLige(sez.tier, sez.category)
        if (r === null) continue
        // Klub z več ekipami šteje po svoji najvišji ligi.
        const obstojeci = rang.get(row.club_id)
        if (obstojeci === undefined || r < obstojeci) rang.set(row.club_id, r)
      }
      setRangKluba(rang)
    } catch (err) {
      setNapaka(err instanceof Error ? err.message : String(err))
    } finally {
      setNalagam(false)
    }
  }

  const sezona = sezone.find(s => s.id === izbranaId) ?? null
  const poId = new Map(ekipe.map(e => [e.id, e]))

  const vhod: PokalEkipa[] = ekipe
    .filter(e => e.draw_number !== null)
    .map(e => ({ teamId: e.id, drawNumber: e.draw_number! }))

  const izidi: PokalIzid[] = tekme.map(t => ({
    homeTeamId: t.home_team_id,
    awayTeamId: t.away_team_id,
    // Pokal neodločenega ne pozna — dokler ni izida, ne napreduje nihče.
    winnerTeamId: t.status !== 'completed' || t.home_score === null || t.away_score === null
      ? null
      : t.home_score > t.away_score ? t.home_team_id
        : t.away_score > t.home_score ? t.away_team_id : null,
  }))

  /*
    Super Pokal je svoje tekmovanje in ne majhen pokal: ena tekma med
    pokalnim prvakom in prvakom Super lige, vedno pri pokalnem prvaku.
    Mesto 1 je prvak in domačin, mesto 2 nasprotnik — žreba ni.
  */
  const jeSuper = sezona?.format === 'super_pokal'

  // Velikost pajka pove žreb te sezone, ne konstanta: moški pokal ima 64 mest,
  // pokal članic 16. Od nje so odvisna tudi imena krogov.
  const velikost = velikostPajka(vhod)
  // Tekma za 3. mesto je ZADNJA v seznamu, za finalom: indeks kroga je tudi
  // round_number nove tekme, zato finale obdrži svojega, kakor doslej.
  const tretje = !jeSuper && imaTekmoZaTretje(sezona)
  // oznakeKrogov(2) bi dal »1. krog«, ker veja i === 0 prevlada nad IME_KROGA.
  const krogi = jeSuper
    ? superPokalKrogi()
    : [
        ...oznakeKrogov(velikost),
        ...(tretje ? [{ stage: 'third_place' as const, naslov: 'Tekma za 3. mesto' }] : []),
      ]
  const prviKrog = krogi[0]?.stage

  /*
    Napake vnosa Super Pokala pokažemo VSEM, ne le adminu, in nad VSEMI
    vrsticami ekip — tudi tistimi brez mesta, ki jih `vhod` odfiltrira. Brez
    tega bi ena sama vpisana ekipa pomenila prosto mesto in pokalni prvak bi
    bil razglašen za zmagovalca brez tekme, tiho in brez opozorila.
  */
  const napakeSuper = jeSuper ? preveriSuperPokal(ekipe) : []

  let pajek: ReturnType<typeof pokalniPajek> = []
  let napakaPajka = ''
  try {
    if (vhod.length) pajek = pokalniPajek(vhod, izidi, velikost, tretje)
  } catch (err) {
    napakaPajka = err instanceof Error ? err.message : String(err)
  }

  /** Odigrana ali razporejena tekma med tema ekipama, če obstaja. */
  function najdiTekmo(a: string | null, b: string | null): Tekma | undefined {
    if (!a || !b) return undefined
    return tekme.find(t =>
      (t.home_team_id === a && t.away_team_id === b) ||
      (t.home_team_id === b && t.away_team_id === a))
  }

  /** Rang pokalne ekipe (prek njenega kluba); brez lige šteje kot najnižji. */
  function rangEkipe(teamId: string): number {
    const clubId = poId.get(teamId)?.club_id
    return (clubId && rangKluba.get(clubId)) || RANG_NEZNAN
  }

  async function ustvariZapisnik(krog: number, a: string, b: string) {
    if (!sezona) return
    setDelam(`${a}|${b}`)
    /*
      Pravili sta dve in nasprotni si:
        pokal       — gosti NIŽJE rangirana ekipa (nižja liga),
        Super Pokal — gosti VEDNO pokalni prvak, torej mesto 1.
      Letos bi `pokalniDomacin` dal isti izid, ker sta oba kluba v Super ligi
      in pri izenačenem rangu obdrži vrstni red para. Odpove pa, brž ko je
      izzivalec iz nižje lige — takrat strani obrne.
    */
    const [home, away] = jeSuper
      ? superPokalDomacin(a, b)
      : pokalniDomacin(a, b, new Map([[a, rangEkipe(a)], [b, rangEkipe(b)]]))
    const { error } = await supabase.from('league_fixtures').insert({
      season_id: sezona.id, round_number: krog,
      home_team_id: home, away_team_id: away,
    })
    if (error) setNapaka(`Zapisnika ni bilo mogoče ustvariti: ${error.message}`)
    else await nalozi(sezona.id)
    setDelam('')
  }

  /**
   * Ročna zamenjava domačina — za pare iz istega ranga, kjer pravilo pravi
   * »nižje uvrščeni iz lanske sezone«, tega pa baza ne pozna.
   *
   * Zavrnemo jo, ko ima tekma izid ali IZPOLNJEN zapisnik: postave in izidi
   * disciplin so vpisani »doma« in »gost«, po obratu pa bi pripadli napačni
   * ekipi.
   *
   * Prej smo zavrnili že ob OBSTOJU zapisnika. To je bilo preveč: odpiranje
   * »Uredi zapisnik« vrstico in prazne discipline ustvari vnaprej, zato je že
   * sam ogled trajno zaklenil ta gumb (pokal članic 2026, Šiška–Sivke).
   * Odslej odloča vsebina — `zapisnikJePrazen` v engines/.
   */
  async function zamenjajDomacina(t: Tekma) {
    if (t.status === 'completed' || t.home_score !== null || t.away_score !== null) {
      setNapaka('Tekma ima izid — domačina ni več mogoče zamenjati.'); return
    }
    const { data: zapisniki, error: zErr } = await supabase.from('league_match_results')
      .select('judges, chief_judge, viewers, time_end, draw_natancno_field, draw_blok4, '
        + 'discipline_results:league_match_discipline_results('
        + 'playground_number, home_score, away_score, home_match_points, away_match_points, '
        + 'home_players, away_players)')
      .eq('fixture_id', t.id)
    // Zavrnjene poizvedbe ne beremo kot »ni zapisnika«: tiho prazen odgovor bi
    // tu pomenil, da obrnemo strani izpolnjenemu zapisniku.
    if (zErr) {
      setNapaka(`Zapisnika ni bilo mogoče preveriti: ${zErr.message}`); return
    }
    if (!zapisnikJePrazen(zapisniki as unknown as Zapisnik[] | null)) {
      setNapaka('Tekma ima izpolnjen zapisnik — najprej ga izbriši, sicer bi se strani obrnile.'); return
    }
    const doma = poId.get(t.home_team_id)?.club_name ?? 'domači'
    const gost = poId.get(t.away_team_id)?.club_name ?? 'gost'
    if (!window.confirm(`Odslej igra doma ${gost} (namesto ${doma}). Zamenjam?`)) return
    setDelam(t.id)
    const { error } = await supabase.from('league_fixtures')
      .update({ home_team_id: t.away_team_id, away_team_id: t.home_team_id })
      .eq('id', t.id)
    if (error) setNapaka(`Zamenjava ni uspela: ${error.message}`)
    else if (izbranaId) await nalozi(izbranaId)
    setDelam('')
  }

  if (nalagam) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-bocce-green" />
      </div>
    )
  }

  if (!sezona) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center">
        <h1 className="text-2xl font-bold text-gray-800 mb-2">Pokal BZS</h1>
        <p className="text-gray-400">Pokalno tekmovanje še ni odprto.</p>
      </div>
    )
  }

  const prosti = pajek.filter(m => m.stage === prviKrog && m.isBye)

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex items-baseline justify-between gap-3 flex-wrap mb-1">
        <h1 className="text-2xl font-bold text-gray-800">Pokal BZS</h1>
        {sezone.length === 1 && <span className="text-sm text-gray-500">{sezona.name}</span>}
      </div>

      {/* Vsak pokal je svoje tekmovanje — svoj žreb, svoj pajek, svoje discipline. */}
      {sezone.length > 1 && (
        <div className="flex gap-1 border-b border-gray-200 mb-4 overflow-x-auto">
          {sezone.map(s => (
            <button key={s.id} onClick={() => setIzbranaId(s.id)}
              className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap transition-colors
                ${s.id === izbranaId
                  ? 'border-bocce-green text-bocce-green'
                  : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
              {s.name}
            </button>
          ))}
        </div>
      )}
      {jeSuper ? (
        <p className="text-sm text-gray-500 mb-6">
          Ena tekma med pokalnim prvakom in prvakom Super lige · če je to ista ekipa, igra pokalni podprvak ·{' '}
          <span title="Mesto 1 je pokalni prvak in domačin, mesto 2 nasprotnik.">
            tekma je vedno pri pokalnem prvaku (D)
          </span>
        </p>
      ) : (
        <p className="text-sm text-gray-500 mb-6">
          {ekipe.length} prijavljenih ekip · izločilni sistem s {velikost} mesti ·{' '}
          {prosti.length} prostih mest v 1. krogu ·{' '}
          <span title="Pri enakem rangu odloči lanska uvrstitev — domačina po potrebi zamenja admin (⇄).">
            nižje rangirana ekipa je domačin (D)
          </span>
        </p>
      )}

      {napakeSuper.length > 0 && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3 mb-6">
          <p className="font-semibold mb-1">⚠ Super Pokal ni pravilno vpisan</p>
          <ul className="list-disc list-inside space-y-0.5">
            {napakeSuper.map(n => <li key={n}>{n}</li>)}
          </ul>
        </div>
      )}

      {napaka && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3 mb-6">
          ⚠ {napaka}
        </div>
      )}
      {napakaPajka && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3 mb-6">
          ⚠ Pajka ni bilo mogoče sestaviti: {napakaPajka}
        </div>
      )}

      <div className="space-y-8">
        {krogi.map(({ stage, naslov }) => {
          const tekmeKroga = pajek.filter(m => m.stage === stage && !m.isBye)
          if (!tekmeKroga.length) return null
          const krogIndex = krogi.findIndex(k => k.stage === stage) + 1
          const znane = tekmeKroga.filter(m => m.teamA && m.teamB)
          if (!znane.length) return null

          return (
            <section key={stage}>
              <h2 className="text-lg font-bold text-gray-800 mb-3">
                {naslov} <span className="text-sm font-normal text-gray-400">· {znane.length} tekem</span>
              </h2>
              <div className="grid md:grid-cols-2 gap-3">
                {znane.map(m => {
                  const a = poId.get(m.teamA!)
                  const b = poId.get(m.teamB!)
                  const tekma = najdiTekmo(m.teamA, m.teamB)
                  const kljuc = `${m.teamA}|${m.teamB}`
                  return (
                    <div key={`${stage}-${m.matchNumber}`}
                      className="bg-white border border-gray-200 rounded-xl px-4 py-3">
                      <div className="flex items-center gap-3 flex-wrap">
                        <div className="flex-1 min-w-0 space-y-1.5">
                          {[a, b].map((e, i) => {
                            const zmagal = m.winner === (i === 0 ? m.teamA : m.teamB)
                            const izid = tekma
                              ? (tekma.home_team_id === e?.id ? tekma.home_score : tekma.away_score)
                              : null
                            const jeDomacin = tekma?.home_team_id === e?.id
                            return (
                              <div key={e?.id ?? i} className="flex items-center gap-2">
                                <KlubskiGrb ime={e?.club_name} logoUrl={e?.club?.logo_url} velikost="sm" />
                                <span className={`flex-1 text-sm truncate ${zmagal ? 'font-semibold text-bocce-green' : 'text-gray-700'}`}>
                                  {e?.club_name ?? '—'}
                                  {jeDomacin && (
                                    <span title="Domačin — nižje rangirana ekipa gosti"
                                      className="ml-1.5 text-[10px] font-semibold text-bocce-green bg-bocce-green/10 px-1 py-0.5 rounded align-middle">D</span>
                                  )}
                                </span>
                                <span className="text-[11px] font-mono text-gray-400 shrink-0">
                                  #{e?.draw_number}
                                </span>
                                {izid !== null && (
                                  <span className="text-sm font-mono font-semibold text-gray-700 w-6 text-right shrink-0">
                                    {izid}
                                  </span>
                                )}
                              </div>
                            )
                          })}
                        </div>
                        <div className="shrink-0 flex items-center gap-1.5">
                          {tekma ? (
                            <>
                              {isAdmin && tekma.status !== 'completed' && (
                                <button onClick={() => zamenjajDomacina(tekma)}
                                  disabled={delam === tekma.id}
                                  title="Zamenjaj domačina (za para iz istega ranga)"
                                  className="text-xs border border-gray-300 text-gray-500 px-2 py-1.5 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50">
                                  ⇄
                                </button>
                              )}
                              <Link to={`/liga/tekma/${tekma.id}`}
                                className="text-xs border border-gray-300 text-gray-600 px-3 py-1.5 rounded-lg hover:bg-gray-50 transition-colors">
                                {tekma.status === 'completed' ? 'Zapisnik' : 'Uredi zapisnik'}
                              </Link>
                            </>
                          ) : isAdmin ? (
                            <button
                              onClick={() => ustvariZapisnik(krogIndex, m.teamA!, m.teamB!)}
                              disabled={delam === kljuc}
                              className="text-xs bg-bocce-green text-white px-3 py-1.5 rounded-lg hover:bg-bocce-green-light transition-colors disabled:opacity-50">
                              {delam === kljuc ? '…' : '+ Zapisnik'}
                            </button>
                          ) : (
                            <span className="text-xs text-gray-400">ni razporejena</span>
                          )}
                        </div>
                      </div>

                      {/*
                        Termin, kraj in glavni sodnik — ista pasica kot na
                        ligaškem razporedu (FixtureRow), le da je tu izpisan
                        CEL datum: pokal tekem ne grupira po dnevih, zato bi
                        sama ura ne povedala, kdaj se tekma igra.

                        Pasica obstaja le ob vpisani tekmi. Dokler je ni, para
                        v pajku poznamo iz žreba, termina pa še nihče ni
                        določil — takrat ni česa izpisati.
                      */}
                      {tekma && (tekma.scheduled_date || tekma.venue || tekma.sodnik) && (
                        <div className="mt-2.5 pt-2 border-t border-gray-100 flex items-center justify-between gap-2 text-xs text-gray-500">
                          <span className="flex items-center gap-2 min-w-0">
                            {tekma.scheduled_date && (
                              <span className="font-medium text-gray-600 whitespace-nowrap">
                                {formatMatchDateTime(tekma.scheduled_date)}
                              </span>
                            )}
                            {tekma.venue && <span className="truncate">📍 {tekma.venue}</span>}
                          </span>
                          {tekma.sodnik && (
                            <span className="flex items-center gap-1 whitespace-nowrap text-gray-600">
                              <WhistleIcon className="w-3.5 h-3.5 text-bocce-green" />
                              {tekma.sodnik}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>

      {!jeSuper && prosti.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg font-bold text-gray-800 mb-1">Prosti v 1. krogu</h2>
          <p className="text-sm text-gray-500 mb-3">
            Ekipe brez nasprotnika napredujejo v 2. krog brez tekme.
          </p>
          <div className="flex flex-wrap gap-2">
            {prosti.map(m => {
              const e = poId.get(m.teamA!)
              return (
                <span key={m.matchNumber}
                  className="flex items-center gap-1.5 bg-white border border-gray-200 rounded-full pl-1.5 pr-3 py-1">
                  <KlubskiGrb ime={e?.club_name} logoUrl={e?.club?.logo_url} velikost="sm" />
                  <span className="text-sm text-gray-700">{e?.club_name ?? '—'}</span>
                  <span className="text-[11px] font-mono text-gray-400">#{e?.draw_number}</span>
                </span>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}
