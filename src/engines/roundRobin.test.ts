import { describe, test, expect } from 'vitest'
import {
  roundRobinStandings, razporedVsakZVsakim, preveriSteviloEkip, preveriRocniZreb, krogiTekem,
  jeVsakZVsakimOdigran, koncniVrstniRedVsakZVsakim,
  NAJMANJ_EKIP_VSAK_Z_VSAKIM, NAJVEC_EKIP_VSAK_Z_VSAKIM,
  type RRMatch,
} from './roundRobin'

const m = (a: string, b: string, sa: number, sb: number): RRMatch =>
  ({ team_a_id: a, team_b_id: b, score_a: sa, score_b: sb, is_bye: false })
const neodigrana = (a: string, b: string): RRMatch =>
  ({ team_a_id: a, team_b_id: b, score_a: null, score_b: null, is_bye: false })
const vrstniRed = (rows: RRMatch[], ime?: (id: string) => string) =>
  roundRobinStandings(rows, ime).map(r => r.teamId)

describe('roundRobinStandings — štetje (zmaga 2, remi 1, poraz 0)', () => {
  test('preprost krog treh: A>B, B>C, A>C', () => {
    const rows = [m('A', 'B', 13, 7), m('B', 'C', 10, 8), m('A', 'C', 12, 5)]
    const s = roundRobinStandings(rows)
    expect(s.map(r => r.teamId)).toEqual(['A', 'B', 'C'])
    expect(s[0]).toMatchObject({ teamId: 'A', played: 2, wins: 2, draws: 0, losses: 0, points: 4, difference: 13 })
    expect(s[1]).toMatchObject({ teamId: 'B', wins: 1, losses: 1, points: 2, difference: -4 })
    expect(s[2]).toMatchObject({ teamId: 'C', wins: 0, losses: 2, points: 0, difference: -9 })
  })

  test('remi da obema 1 točko', () => {
    const s = roundRobinStandings([m('A', 'B', 9, 9)])
    expect(s.find(r => r.teamId === 'A')).toMatchObject({ draws: 1, points: 1 })
    expect(s.find(r => r.teamId === 'B')).toMatchObject({ draws: 1, points: 1 })
  })

  test('prosti (bye) in nedokončane tekme se ne štejejo', () => {
    const rows: RRMatch[] = [
      { team_a_id: 'A', team_b_id: null, score_a: 6, score_b: 0, is_bye: true },
      neodigrana('A', 'B'),
      m('A', 'B', 10, 5),
    ]
    const s = roundRobinStandings(rows)
    expect(s.find(r => r.teamId === 'A')).toMatchObject({ played: 1, wins: 1, points: 2 })
  })

  test('po žrebu so na lestvici vse ekipe, tudi brez odigrane tekme', () => {
    // Prej je bila lestvica do prvega izida prazna, ekipa brez tekme pa
    // je na njej manjkala.
    const s = roundRobinStandings([neodigrana('A', 'B'), neodigrana('C', 'A'), m('B', 'C', 13, 4)])
    expect(s.map(r => r.teamId).sort()).toEqual(['A', 'B', 'C'])
    expect(s.find(r => r.teamId === 'A')).toMatchObject({ played: 0, points: 0, difference: 0 })
  })
})

describe('roundRobinStandings — izenačeni (pravilo državnih lig BZS brez razlike match točk)', () => {
  test('2. medsebojna tekma odloči pred skupno razliko', () => {
    // A in B po 4 točke. A ima mnogo boljšo skupno razliko, a je B premagal A.
    const rows = [
      m('A', 'C', 13, 0), m('A', 'D', 13, 0), m('B', 'A', 13, 12),
      m('B', 'D', 13, 11), m('C', 'B', 13, 11), m('D', 'C', 13, 12),
    ]
    const s = roundRobinStandings(rows)
    expect(s.map(r => r.teamId)).toEqual(['B', 'A', 'D', 'C'])
    expect(s[1].difference).toBeGreaterThan(s[0].difference) // A bi bil po stari lestvici prvi
  })

  test('3. pri krogu treh (vsak ima eno medsebojno zmago) odloči medsebojna razlika', () => {
    // A–B 13:5 (A +8), B–C 13:10 (B +3), C–A 13:12 (C +1)
    // medsebojne razlike: A +7, C −2, B −5
    const rows = [m('A', 'B', 13, 5), m('B', 'C', 13, 10), m('C', 'A', 13, 12)]
    expect(vrstniRed(rows)).toEqual(['A', 'C', 'B'])
  })

  test('3. medsebojna razlika šteje samo tekme med izenačenimi, nato 4. skupna razlika', () => {
    // A, B, C po 4 točke (krog med njimi), D brez točk.
    //   A–B 13:10, B–C 13:12, C–A 13:8 → medsebojno: C +4, A −2, B −2
    //   nad D: A +13, B +8, C +1      → skupno:     A +11, B +6, C +5
    // C je po skupni razliki zadnji, po medsebojni prvi. Če bi kriterij 3
    // štel vse tekme, bi bil vrstni red A, B, C.
    const rows = [
      m('A', 'B', 13, 10), m('B', 'C', 13, 12), m('C', 'A', 13, 8),
      m('A', 'D', 13, 0), m('B', 'D', 13, 5), m('C', 'D', 13, 12),
    ]
    expect(vrstniRed(rows)).toEqual(['C', 'A', 'B', 'D'])
  })

  test('4. skupna razlika, kadar se izenačeni (še) niso srečali', () => {
    const rows = [m('A', 'C', 13, 2), m('B', 'D', 13, 10), neodigrana('A', 'B'), neodigrana('C', 'D')]
    expect(vrstniRed(rows)).toEqual(['A', 'B', 'D', 'C'])
  })

  test('skupne dosežene točke niso več merilo', () => {
    // A in B: enake točke, nista se srečala, enaka razlika +5; B je dosegel
    // več točk (18:13 proti 13:8). Stara lestvica bi dala B naprej — zdaj
    // odloči ime.
    const rows = [m('A', 'C', 13, 8), m('B', 'D', 18, 13), neodigrana('A', 'B')]
    expect(vrstniRed(rows, id => ({ A: 'Antič', B: 'Bizjak' } as Record<string, string>)[id] ?? id).slice(0, 2))
      .toEqual(['A', 'B'])
  })

  test('5. ime po slovenski abecedi, ko je vse drugo enako', () => {
    const imena: Record<string, string> = { X: 'Žagar', Y: 'Čeh', Z: 'Cotič' }
    const rows = [m('X', 'Q', 13, 3), m('Y', 'R', 13, 3), m('Z', 'S', 13, 3)]
    // C < Č < Ž
    expect(vrstniRed(rows, id => imena[id] ?? id).slice(0, 3)).toEqual(['Z', 'Y', 'X'])
  })

  test('brez imen je vrstni red vseeno določen (po id)', () => {
    const rows = [m('B', 'D', 13, 3), m('A', 'C', 13, 3)]
    expect(vrstniRed(rows).slice(0, 2)).toEqual(['A', 'B'])
  })
})

describe('razporedVsakZVsakim — Berger, enokrožno, 3–5 ekip', () => {
  test.each([3, 4, 5])('%i ekip: vsak par natanko enkrat', n => {
    const r = razporedVsakZVsakim(n)
    expect(r).toHaveLength((n * (n - 1)) / 2)
    const pari = new Set(r.map(t => [t.a, t.b].sort().join('-')))
    expect(pari.size).toBe(r.length)
    for (const t of r) {
      expect(t.a).not.toBe(t.b)
      expect(t.a).toBeGreaterThanOrEqual(1); expect(t.a).toBeLessThanOrEqual(n)
      expect(t.b).toBeGreaterThanOrEqual(1); expect(t.b).toBeLessThanOrEqual(n)
    }
  })

  test.each([3, 4, 5])('%i ekip: nihče ne igra dvakrat v istem krogu, v krogu floor(N/2) tekem', n => {
    const r = razporedVsakZVsakim(n)
    const poKrogih = new Map<number, number[]>()
    for (const t of r) poKrogih.set(t.krog, [...(poKrogih.get(t.krog) ?? []), t.a, t.b])
    expect(poKrogih.size).toBe(n % 2 === 0 ? n - 1 : n)
    for (const ekipe of poKrogih.values()) {
      expect(new Set(ekipe).size).toBe(ekipe.length)
      expect(ekipe.length / 2).toBe(Math.floor(n / 2))
    }
  })

  test.each([3, 4, 5])('%i ekip: številke tekem so 1..M po krogih', n => {
    const r = razporedVsakZVsakim(n)
    expect(r.map(t => t.stevilka)).toEqual(r.map((_, i) => i + 1))
    for (let i = 1; i < r.length; i++) expect(r[i].krog).toBeGreaterThanOrEqual(r[i - 1].krog)
  })

  test('4 ekipe: točno po Prilogi B', () => {
    expect(razporedVsakZVsakim(4).map(t => [t.krog, t.a, t.b])).toEqual([
      [1, 1, 4], [1, 2, 3], [2, 4, 3], [2, 1, 2], [3, 2, 4], [3, 3, 1],
    ])
  })

  test('5 ekip: tabela za 6, tekme proti prosti številki 6 izpadejo', () => {
    const r = razporedVsakZVsakim(5)
    expect(r.every(t => t.a !== 6 && t.b !== 6)).toBe(true)
    expect(r.filter(t => t.krog === 1).map(t => [t.a, t.b])).toEqual([[2, 5], [3, 4]]) // 1 počiva
  })

  test('meje: 3–5', () => {
    expect(NAJMANJ_EKIP_VSAK_Z_VSAKIM).toBe(3)
    expect(NAJVEC_EKIP_VSAK_Z_VSAKIM).toBe(5)
    expect(() => razporedVsakZVsakim(2)).toThrow(/vsaj 3/)
    expect(() => razporedVsakZVsakim(6)).toThrow(/največ 5/)
    expect(() => razporedVsakZVsakim(4.5)).toThrow()
    expect(preveriSteviloEkip(0)).toMatch(/vsaj 3/)
    expect(preveriSteviloEkip(3)).toBeNull()
    expect(preveriSteviloEkip(5)).toBeNull()
    expect(preveriSteviloEkip(6)).toMatch(/največ 5/)
  })
})

describe('preveriRocniZreb — žreb z listki', () => {
  test('popoln vnos je v redu, ne glede na vrstni red ekip', () => {
    expect(preveriRocniZreb([3, 1, 5, 2, 4])).toBeNull()
    expect(preveriRocniZreb([1, 2, 3])).toBeNull()
  })

  test('manjkajoče številke', () => {
    expect(preveriRocniZreb([null, null, null, null, null])).toMatch(/Vpiši žrebne številke \(1–5\)/)
    expect(preveriRocniZreb([3, null, 5, undefined, 4])).toMatch(/manjka še 2 od 5/)
  })

  test('številka zunaj 1..N ali necela', () => {
    expect(preveriRocniZreb([1, 2, 3, 4, 6])).toMatch(/od 1 do 5 \(vpisano 6\)/)
    expect(preveriRocniZreb([0, 1, 2, 3])).toMatch(/od 1 do 4 \(vpisano 0\)/)
    expect(preveriRocniZreb([1, 2.5, 3])).toMatch(/vpisano 2.5/)
    expect(preveriRocniZreb([1, NaN, 3])).toMatch(/vpisano NaN/)
  })

  test('podvojena številka', () => {
    expect(preveriRocniZreb([2, 1, 2, 4, 5])).toBe('Številka 2 je vpisana dvakrat.')
  })
})

/**
 * Sintetična razporeda, vnesena »na roko« — tako kot prvenstvi pred tem
 * orodjem: pari po krogih, a ne v Bergerjevem vrstnem redu. Ekipe so
 * označene z žrebano številko (seed v group_teams).
 */
const t = (n: number, a: number, b: number, sa: number, sb: number) =>
  ({ match_number: n, team_a_id: `s${a}`, team_b_id: `s${b}`, score_a: sa, score_b: sb, is_bye: false })
const ROCNI_4 = [
  t(1, 3, 4, 13, 6), t(2, 2, 1, 13, 9), t(3, 1, 3, 13, 11),
  t(4, 2, 4, 13, 2), t(5, 4, 1, 7, 13), t(6, 3, 2, 4, 13),
]
const ROCNI_5 = [
  t(1, 3, 4, 20, 17), t(2, 2, 5, 9, 16), t(3, 1, 2, 22, 12), t(4, 5, 3, 19, 14),
  t(5, 3, 1, 10, 21), t(6, 4, 5, 25, 20), t(7, 1, 4, 18, 17), t(8, 2, 3, 11, 15),
  t(9, 4, 2, 19, 13), t(10, 5, 1, 17, 24),
]

describe('krogiTekem — razpored po krogih za prikaz', () => {
  const izRazporeda = (n: number) => razporedVsakZVsakim(n).map(r =>
    ({ match_number: r.stevilka, team_a_id: `s${r.a}`, team_b_id: `s${r.b}`, krog: r.krog }))

  test.each([3, 4, 5])('%i ekip: krogi se ujemajo z generatorjem', n => {
    const tekme = izRazporeda(n)
    const krogi = krogiTekem(tekme)
    expect(krogi).not.toBeNull()
    for (const k of krogi!) for (const x of k.tekme) expect(x.krog).toBe(k.krog)
  })

  test('ročno vnesena razporeda se tudi razdelita v veljavne kroge', () => {
    expect(krogiTekem(ROCNI_4)?.map(k => k.tekme.length)).toEqual([2, 2, 2])
    expect(krogiTekem(ROCNI_5)?.map(k => k.tekme.length)).toEqual([2, 2, 2, 2, 2])
  })

  test('manjkajoča tekma ali ekipa dvakrat v krogu → brez krogov', () => {
    expect(krogiTekem(ROCNI_4.slice(0, 5))).toBeNull()
    const zamesane = ROCNI_4.map(x => ({ ...x }))
    ;[zamesane[1].match_number, zamesane[2].match_number] = [3, 2] // 3–4 in 1–3 v istem krogu
    expect(krogiTekem(zamesane)).toBeNull()
    expect(krogiTekem([])).toBeNull()
  })
})

describe('končni vrstni red', () => {
  test('dokler ni odigrana zadnja tekma, ga ni', () => {
    const rows = ROCNI_4.map((x, i) => i === 5 ? { ...x, score_a: null, score_b: null } : x)
    expect(jeVsakZVsakimOdigran(rows)).toBe(false)
    expect(koncniVrstniRedVsakZVsakim(rows).size).toBe(0)
  })

  test('razpored, ki mu tekma manjka, ni odigran', () => {
    expect(jeVsakZVsakimOdigran(ROCNI_4.slice(0, 5))).toBe(false)
    expect(jeVsakZVsakimOdigran([])).toBe(false)
  })

  test('4 ekipe brez izenačenja', () => {
    expect(jeVsakZVsakimOdigran(ROCNI_4)).toBe(true)
    expect([...koncniVrstniRedVsakZVsakim(ROCNI_4)]).toEqual([
      ['s2', 1], ['s1', 2], ['s3', 3], ['s4', 4],
    ])
  })

  test('5 ekip: trojno izenačenje v krogu razreši medsebojna razlika', () => {
    // s3, s4, s5 po 4 točke; s3>s4 (+3), s4>s5 (+5), s5>s3 (+5)
    // medsebojno: s4 +2, s5 0, s3 −2
    expect([...koncniVrstniRedVsakZVsakim(ROCNI_5)]).toEqual([
      ['s1', 1], ['s4', 2], ['s5', 3], ['s3', 4], ['s2', 5],
    ])
  })
})
