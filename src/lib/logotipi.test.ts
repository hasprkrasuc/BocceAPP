import { describe, test, expect } from 'vitest'
import { merePomanjsane, koncnicaSlike, potIzUrl, kandidatiZaPomanjsanje } from './logotipi'

const url = (pot: string) => `https://x.supabase.co/storage/v1/object/public/media/${pot}`

describe('merePomanjsane', () => {
  test('ohrani razmerje in omeji daljšo stranico', () => {
    expect(merePomanjsane(4000, 3000, 400)).toEqual({ sirina: 400, visina: 300 })
    expect(merePomanjsane(1000, 4000, 400)).toEqual({ sirina: 100, visina: 400 })
  })
  test('majhne slike ne poveča', () => {
    expect(merePomanjsane(120, 80, 400)).toEqual({ sirina: 120, visina: 80 })
  })
  test('zelo ozka slika ne pade na 0', () => {
    expect(merePomanjsane(10_000, 5, 400).visina).toBe(1)
  })
})

test('koncnicaSlike sledi tipu rezultata', () => {
  expect([koncnicaSlike('image/jpeg'), koncnicaSlike('image/webp'), koncnicaSlike('image/png')])
    .toEqual(['jpg', 'webp', 'png'])
})

test('potIzUrl prepozna samo naslove iz vedra media', () => {
  expect(potIzUrl(url('clubs/logos/a-1.png'))).toBe('clubs/logos/a-1.png')
  expect(potIzUrl('https://drugje.si/logo.png')).toBeNull()
})

describe('kandidatiZaPomanjsanje', () => {
  const velikosti = new Map([
    ['clubs/logos/velik.png', 9_000_000],
    ['clubs/logos/srednji.png', 400_000],
    ['clubs/logos/majhen.png', 40_000],
    ['clubs/logos/k-1-mala.webp', 300_000],
  ])
  const klub = (id: string, pot: string | null) => ({ id, name: `BK ${id}`, logo_url: pot && url(pot) })

  test('vzame le prevelike, največje najprej', () => {
    const k = kandidatiZaPomanjsanje(
      [klub('s', 'clubs/logos/srednji.png'), klub('v', 'clubs/logos/velik.png'),
        klub('m', 'clubs/logos/majhen.png'), klub('brez', null)],
      velikosti)
    expect(k.map(x => x.id)).toEqual(['v', 's'])
    expect(k[0]).toMatchObject({ pot: 'clubs/logos/velik.png', velikost: 9_000_000, url: url('clubs/logos/velik.png') })
  })

  test('že pomanjšanega in neznane datoteke ne vzame', () => {
    expect(kandidatiZaPomanjsanje(
      [klub('p', 'clubs/logos/k-1-mala.webp'), klub('n', 'clubs/logos/ni-ga.png')], velikosti)).toEqual([])
  })
})
