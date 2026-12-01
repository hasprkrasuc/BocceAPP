/**
 * VSAK Z VSAKIM — enokrožni sistem za državna prvenstva in turnirje.
 *
 * Vsaka ekipa (par ali posameznik) igra z vsako drugo natanko enkrat. Igra se
 * v eni skupini s 3 do 5 ekipami — tako se igrajo DP, kjer je prijavljenih
 * premalo za skupine z izločilnim delom (npr. DP Igra v krog Mladinke 2026,
 * DP Dvojice U14 2026). Razpored je Bergerjev, enak kot pri ligah
 * (`engines/berger.ts`, BZS Priloga B).
 *
 * LESTVICA — zmaga 2 točki, remi 1, poraz 0. Ob enakem številu točk velja
 * isti vrstni red kot pri državnih ligah BZS (`engines/league.ts`), le brez
 * skupne razlike match točk, ker je tu ni:
 *
 *   1. točke
 *   2. medsebojne tekme          — točke (2/1/0) iz tekem med izenačenimi
 *   3. medsebojna razlika        — doseženi − prejeti v tekmah med izenačenimi
 *   4. skupna razlika            — doseženi − prejeti v vseh tekmah
 *   5. ime                       — deterministično, da ni deljenih mest
 *
 * Zakaj kriterij 2 šteje točke tekem in ne match točk: tekma na prvenstvu je
 * ena sama igra. Pri ligi je med izidom srečanja (2/1/0) in točkami iger še
 * vmesna raven — match točke disciplin. Tu te ravni ni, zato »medsebojne match
 * točke« pomenijo, kdo je koga premagal, »skupne razlike match točk« pa sploh
 * ni (lastnik, 30. 11. 2026). Točke igre (13:7, pri krogu 23:15) so na mestu
 * lige boule točk — od tod kriterija 3 in 4.
 *
 * Kakor pri ligi se mini-liga izračuna enkrat, med VSEMI ekipami z enakim
 * številom točk; ekipe, ki ostanejo izenačene, se ne preračunavajo znova med
 * sabo, ampak gredo naprej na kriterij 3.
 *
 * Do 30. 11. 2026 je lestvica po točkah gledala skupno razliko in nato
 * dosežene točke, medsebojnih tekem pa ne.
 */

import { bergerSchedule } from './berger'

/** Najmanj ekip v sistemu vsak z vsakim (pri dveh je to ena sama tekma). */
export const NAJMANJ_EKIP_VSAK_Z_VSAKIM = 3
/**
 * Največ ekip. Tudi na DP se vsak z vsakim igra z največ 5 ekipami ali
 * tekmovalci (lastnik, 30. 11. 2026); toliko dovoli tudi CHECK nad
 * `tournament_groups.group_size` (3, 4, 5), saj se tekmovanje igra v eni
 * skupini velikosti N.
 */
export const NAJVEC_EKIP_VSAK_Z_VSAKIM = 5

export interface RRMatch {
  team_a_id: string | null
  team_b_id: string | null
  score_a: number | null
  score_b: number | null
  is_bye?: boolean
}

export interface RRTeamStat {
  teamId: string
  played: number
  wins: number
  draws: number
  losses: number
  scoreFor: number
  scoreAgainst: number
  /** scoreFor − scoreAgainst; kriterij 4. */
  difference: number
  points: number
}

/** Tekma je odigrana, kadar ima obe ekipi in oba rezultata. */
function jeOdigrana(m: RRMatch): m is RRMatch & {
  team_a_id: string; team_b_id: string; score_a: number; score_b: number
} {
  return !m.is_bye && !!m.team_a_id && !!m.team_b_id && m.score_a != null && m.score_b != null
}

/** Točke za izid z vidika ekipe, ki je dosegla `za` in prejela `proti`. */
function tockeIzida(za: number, proti: number): number {
  return za > proti ? 2 : za === proti ? 1 : 0
}

/**
 * Lestvica po pravilu zgoraj.
 *
 * Na lestvici so VSE ekipe iz razporeda, tudi tiste, ki še niso odigrale — po
 * žrebu je lestvica tako polna, z ničlami, namesto prazna do prvega izida.
 *
 * @param imeEkipe ime za kriterij 5; brez njega odloči id (deterministično).
 */
export function roundRobinStandings(
  matches: RRMatch[],
  imeEkipe: (teamId: string) => string = id => id,
): RRTeamStat[] {
  const stats = new Map<string, RRTeamStat>()
  const ensure = (id: string): RRTeamStat => {
    let s = stats.get(id)
    if (!s) {
      s = { teamId: id, played: 0, wins: 0, draws: 0, losses: 0, scoreFor: 0, scoreAgainst: 0, difference: 0, points: 0 }
      stats.set(id, s)
    }
    return s
  }

  for (const m of matches) {
    if (m.is_bye) continue
    if (m.team_a_id) ensure(m.team_a_id)
    if (m.team_b_id) ensure(m.team_b_id)
  }

  const odigrane = matches.filter(jeOdigrana)
  for (const m of odigrane) {
    const a = ensure(m.team_a_id), b = ensure(m.team_b_id)
    a.played++; b.played++
    a.scoreFor += m.score_a; a.scoreAgainst += m.score_b
    b.scoreFor += m.score_b; b.scoreAgainst += m.score_a
    if (m.score_a > m.score_b) { a.wins++; b.losses++ }
    else if (m.score_a < m.score_b) { b.wins++; a.losses++ }
    else { a.draws++; b.draws++ }
    a.points += tockeIzida(m.score_a, m.score_b)
    b.points += tockeIzida(m.score_b, m.score_a)
  }
  for (const s of stats.values()) s.difference = s.scoreFor - s.scoreAgainst

  // 1. točke
  const poTockah = [...stats.values()].sort((x, y) => y.points - x.points)

  const out: RRTeamStat[] = []
  let i = 0
  while (i < poTockah.length) {
    let j = i + 1
    while (j < poTockah.length && poTockah[j].points === poTockah[i].points) j++
    const skupina = poTockah.slice(i, j)
    if (skupina.length > 1) razvrstiIzenacene(skupina, odigrane, imeEkipe)
    out.push(...skupina)
    i = j
  }
  return out
}

/** Kriteriji 2–5 nad skupino ekip z enakim številom točk (na mestu). */
function razvrstiIzenacene(
  skupina: RRTeamStat[],
  odigrane: Array<RRMatch & { team_a_id: string; team_b_id: string; score_a: number; score_b: number }>,
  imeEkipe: (teamId: string) => string,
): void {
  const ids = new Set(skupina.map(s => s.teamId))
  const med = new Map<string, { tocke: number; razlika: number }>()
  for (const s of skupina) med.set(s.teamId, { tocke: 0, razlika: 0 })

  for (const m of odigrane) {
    if (!ids.has(m.team_a_id) || !ids.has(m.team_b_id)) continue
    const a = med.get(m.team_a_id)!, b = med.get(m.team_b_id)!
    a.tocke += tockeIzida(m.score_a, m.score_b)
    b.tocke += tockeIzida(m.score_b, m.score_a)
    a.razlika += m.score_a - m.score_b
    b.razlika += m.score_b - m.score_a
  }

  skupina.sort((x, y) => {
    const X = med.get(x.teamId)!, Y = med.get(y.teamId)!
    if (Y.tocke !== X.tocke) return Y.tocke - X.tocke                 // 2. medsebojne tekme
    if (Y.razlika !== X.razlika) return Y.razlika - X.razlika         // 3. medsebojna razlika
    if (y.difference !== x.difference) return y.difference - x.difference // 4. skupna razlika
    return imeEkipe(x.teamId).localeCompare(imeEkipe(y.teamId), 'sl') // 5. ime
      || x.teamId.localeCompare(y.teamId)
  })
}

// ────────────────────────────────────────────────────────────────
// RAZPORED
// ────────────────────────────────────────────────────────────────

/** Ena tekma razporeda; `a` in `b` sta žrebani številki ekip (1..N). */
export interface TekmaVsakZVsakim {
  /** Bergerjev krog (1..N−1 pri sodem, 1..N pri lihem številu ekip). */
  krog: number
  /** Zaporedna številka tekme (1..M), po krogih — `matches.match_number`. */
  stevilka: number
  a: number
  b: number
}

/** Besedilo napake ali `null`, če je število ekip primerno. */
export function preveriSteviloEkip(stEkip: number): string | null {
  if (!Number.isInteger(stEkip) || stEkip < NAJMANJ_EKIP_VSAK_Z_VSAKIM) {
    return `Za sistem vsak z vsakim so potrebne vsaj ${NAJMANJ_EKIP_VSAK_Z_VSAKIM} potrjene prijave (zdaj ${stEkip}).`
  }
  if (stEkip > NAJVEC_EKIP_VSAK_Z_VSAKIM) {
    return `Sistem vsak z vsakim se igra z največ ${NAJVEC_EKIP_VSAK_Z_VSAKIM} ekipami (zdaj ${stEkip} potrjenih). Zavrni odvečne prijave.`
  }
  return null
}

/**
 * Preveri ročno vpisane žrebne številke — žreb z listki, opravljen na kraju
 * tekmovanja. Vsaka ekipa mora imeti celo število od 1 do N in vsako
 * številko natanko ena ekipa; sicer bi razpored koga izpustil ali podvojil.
 *
 * `stevilke` so v vrstnem redu ekip, `null` pomeni, da številka še ni vpisana.
 * Vrne besedilo napake ali `null`, če je vnos popoln.
 */
export function preveriRocniZreb(stevilke: Array<number | null | undefined>): string | null {
  const n = stevilke.length
  const manjka = stevilke.filter(s => s == null).length
  if (manjka > 0) {
    return manjka === n
      ? `Vpiši žrebne številke (1–${n}).`
      : `Vpiši žrebno številko vsem ekipam — manjka še ${manjka} od ${n}.`
  }
  const videne = new Set<number>()
  for (const s of stevilke as number[]) {
    if (!Number.isInteger(s) || s < 1 || s > n) return `Žrebne številke so od 1 do ${n} (vpisano ${s}).`
    if (videne.has(s)) return `Številka ${s} je vpisana dvakrat.`
    videne.add(s)
  }
  return null
}

/**
 * Enokrožni Bergerjev razpored za 3–5 ekip.
 *
 * Številke tekem gredo po krogih (1. krog: tekmi 1 in 2 …), zato je iz
 * `match_number` mogoče razbrati krog — glej `krogiTekem`. Pri lihem številu
 * ekip ena v vsakem krogu počiva; tekme »proti prosti« se ne zapišejo.
 *
 * @throws pri številu ekip zunaj 3–5
 */
export function razporedVsakZVsakim(stEkip: number): TekmaVsakZVsakim[] {
  const napaka = preveriSteviloEkip(stEkip)
  if (napaka) throw new Error(napaka)
  return bergerSchedule(stEkip).map((g, i) => ({ krog: g.round, stevilka: i + 1, a: g.home, b: g.away }))
}

/**
 * Tekme, razdeljene po krogih — za prikaz razporeda.
 *
 * Krog se razbere iz zaporedne številke: v vsakem krogu je floor(N/2) tekem.
 * Tako sta bili vneseni tudi prvenstvi pred tem orodjem. Kadar razdelitev ni
 * veljavna (manjka tekma, številke niso zaporedne, ekipa bi v krogu igrala
 * dvakrat), vrne `null` in prikaz ostane navaden seznam — raje brez krogov
 * kot z napačnimi.
 */
export function krogiTekem<T extends { match_number: number; team_a_id: string | null; team_b_id: string | null; is_bye?: boolean }>(
  matches: T[],
): Array<{ krog: number; tekme: T[] }> | null {
  const prave = matches.filter(m => !m.is_bye)
  const ekipe = new Set<string>()
  for (const m of prave) {
    if (!m.team_a_id || !m.team_b_id) return null
    ekipe.add(m.team_a_id); ekipe.add(m.team_b_id)
  }
  const n = ekipe.size
  if (n < 2 || prave.length !== (n * (n - 1)) / 2) return null

  const urejene = [...prave].sort((x, y) => x.match_number - y.match_number)
  if (urejene.some((m, i) => m.match_number !== i + 1)) return null

  const naKrog = Math.floor(n / 2)
  const krogi: Array<{ krog: number; tekme: T[] }> = []
  for (const m of urejene) {
    const krog = Math.ceil(m.match_number / naKrog)
    let k = krogi.at(-1)
    if (!k || k.krog !== krog) { k = { krog, tekme: [] }; krogi.push(k) }
    k.tekme.push(m)
  }
  for (const k of krogi) {
    const v = new Set<string>()
    for (const m of k.tekme) {
      if (v.has(m.team_a_id!) || v.has(m.team_b_id!)) return null
      v.add(m.team_a_id!); v.add(m.team_b_id!)
    }
  }
  return krogi
}

// ────────────────────────────────────────────────────────────────
// KONČNI VRSTNI RED
// ────────────────────────────────────────────────────────────────

/**
 * Ali je odigran ves krog: vsaka ekipa z vsako, vse tekme z izidom.
 *
 * Šteje se tudi število tekem — razpored, ki mu tekma manjka, ni odigran,
 * četudi imajo vse zapisane tekme izid.
 */
export function jeVsakZVsakimOdigran(matches: RRMatch[]): boolean {
  const prave = matches.filter(m => !m.is_bye)
  if (prave.length === 0) return false
  const ekipe = new Set<string>()
  for (const m of prave) {
    if (!jeOdigrana(m)) return false
    ekipe.add(m.team_a_id); ekipe.add(m.team_b_id)
  }
  const n = ekipe.size
  return prave.length === (n * (n - 1)) / 2
}

/**
 * Končni vrstni red (id ekipe → mesto 1..N) po zadnji tekmi; prej prazen.
 * Mesta niso deljena — kriterij 5 razvrsti tudi popolnoma izenačene.
 */
export function koncniVrstniRedVsakZVsakim(
  matches: RRMatch[],
  imeEkipe?: (teamId: string) => string,
): Map<string, number> {
  if (!jeVsakZVsakimOdigran(matches)) return new Map()
  return new Map(roundRobinStandings(matches, imeEkipe).map((s, i) => [s.teamId, i + 1]))
}
