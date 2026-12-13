import { describe, test, expect } from 'vitest'
import {
  RANG_KATEGORIJE, PRAZEN_RANG, rangKategorijaPrvenstva, kategorijaPoSpolu,
  spoliIgralcev, rangPoIgralcu, type RangPoKategorijah,
} from './rangNosilci'
import { nosilnaVrednost } from './tournamentPlacement'

const lestvica = (deli: Partial<RangPoKategorijah>): RangPoKategorijah => ({ ...PRAZEN_RANG, ...deli })

describe('rangKategorijaPrvenstva', () => {
  test.each(RANG_KATEGORIJE)('%s gre v svojo kategorijo', k => {
    expect(rangKategorijaPrvenstva(k)).toBe(k)
  })

  test('mladinke in U14 se NE izgubijo (prej: null)', () => {
    // Stara preslikava je poznala samo men/women/u18; žreb za ti dve prvenstvi
    // je zato imel same ničle.
    expect(rangKategorijaPrvenstva('u18_women')).toBe('u18_women')
    expect(rangKategorijaPrvenstva('u14')).toBe('u14')
  })

  test('mixed in neznano nimata ene same kategorije', () => {
    expect(rangKategorijaPrvenstva('mixed')).toBeNull()
    expect(rangKategorijaPrvenstva('u12')).toBeNull()
    expect(rangKategorijaPrvenstva('')).toBeNull()
    expect(rangKategorijaPrvenstva(null)).toBeNull()
    expect(rangKategorijaPrvenstva(undefined)).toBeNull()
  })
})

describe('kategorijaPoSpolu — isto pravilo kot rang lestvica', () => {
  test('Ž ženske, M moški, prazno nič', () => {
    expect(kategorijaPoSpolu('Ž')).toBe('women')
    expect(kategorijaPoSpolu('M')).toBe('men')
    expect(kategorijaPoSpolu(null)).toBeNull()
    expect(kategorijaPoSpolu(undefined)).toBeNull()
    expect(kategorijaPoSpolu('')).toBeNull()
  })
})

describe('spoliIgralcev', () => {
  test('prebere spol obeh igralcev, gosta (brez id-ja) preskoči', () => {
    const spoli = spoliIgralcev([
      { player1_id: 'a', player2_id: 'b', player1: { gender: 'M' }, player2: { gender: 'Ž' } },
      { player1_id: null, player2_id: 'c', player1: null, player2: { gender: null } },
    ])
    expect([...spoli]).toEqual([['a', 'M'], ['b', 'Ž'], ['c', null]])
  })
})

describe('rangPoIgralcu — kategorije z lastno lestvico', () => {
  const r = lestvica({
    men: [{ playerId: 'm1', rang: 40 }],
    women: [{ playerId: 'z1', rang: 30 }],
    u18: [{ playerId: 'u1', rang: 20 }],
    u18_women: [{ playerId: 'uz1', rang: 15 }],
    u14: [{ playerId: 'k1', rang: 5 }],
  })

  test.each([
    ['men', { m1: 40 }], ['women', { z1: 30 }], ['u18', { u1: 20 }],
    ['u18_women', { uz1: 15 }], ['u14', { k1: 5 }],
  ])('%s vzame samo svojo lestvico', (kat, pricakovano) => {
    expect(rangPoIgralcu(kat, r)).toEqual(pricakovano)
  })

  test('neznana kategorija: prazno (žreb ima le ročne vrednosti)', () => {
    expect(rangPoIgralcu('u12', r)).toEqual({})
    expect(rangPoIgralcu(null, r)).toEqual({})
  })
})

describe('rangPoIgralcu — MIX dvojice', () => {
  const r = lestvica({
    men: [{ playerId: 'm1', rang: 40 }, { playerId: 'm2', rang: 10 }, { playerId: 'x', rang: 99 }],
    women: [{ playerId: 'z1', rang: 30 }, { playerId: 'z2', rang: 8 }, { playerId: 'x', rang: 7 }],
  })
  const spoli = new Map<string, string | null | undefined>([
    ['m1', 'M'], ['z1', 'Ž'], ['m2', 'M'], ['z2', 'Ž'],
  ])

  test('moški dobi točke iz lestvice Moški, ženska iz Ženske', () => {
    expect(rangPoIgralcu('mixed', r, spoli)).toEqual({ m1: 40, z1: 30, m2: 10, z2: 8 })
  })

  test('par je vsota obeh (kot vsak par)', () => {
    const rp = rangPoIgralcu('mixed', r, spoli)
    expect(nosilnaVrednost(rp.m1, rp.z1, true)).toBe(70)
    expect(nosilnaVrednost(rp.m2, rp.z2, true)).toBe(18)
  })

  test('igralec v OBEH lestvicah dobi točke po spolu, ne seštevka', () => {
    // Žensko, ki igra tudi v moški ligi, bi brez spola štela dvakrat.
    expect(rangPoIgralcu('mixed', r, new Map([['x', 'Ž']]))).toEqual({ x: 7 })
    expect(rangPoIgralcu('mixed', r, new Map([['x', 'M']]))).toEqual({ x: 99 })
  })

  test('brez vpisanega spola ni točk (ročna vrednost)', () => {
    expect(rangPoIgralcu('mixed', r, new Map([['m1', null], ['z1', undefined]]))).toEqual({})
  })

  test('igralec, ki ga ni na lestvici ali v prijavah, točk ne dobi', () => {
    expect(rangPoIgralcu('mixed', r, new Map([['nov', 'M']]))).toEqual({})
    expect(rangPoIgralcu('mixed', r)).toEqual({}) // brez prijav
  })

  test('Mix ne bere drugih lestvic (U18, U14)', () => {
    const z = lestvica({ u18: [{ playerId: 'u1', rang: 20 }], u14: [{ playerId: 'k1', rang: 5 }] })
    expect(rangPoIgralcu('mixed', z, new Map([['u1', 'M'], ['k1', 'Ž']]))).toEqual({})
  })
})

describe('PRAZEN_RANG', () => {
  test('ima vse kategorije, tudi nove', () => {
    expect(Object.keys(PRAZEN_RANG).sort()).toEqual([...RANG_KATEGORIJE].sort())
  })
})
