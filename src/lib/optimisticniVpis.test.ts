import { describe, test, expect, vi } from 'vitest'
import {
  ustvariVrsto, vpisiOptimisticno, zRokom, zapisiSPreverjanjem, CakajociVpisi, NepreverjenZapis,
  type OptimisticniVpis,
} from './optimisticniVpis'

/** Obljuba, ki jo test sam razreši — posnema počasen strežnik. */
function rocna() {
  let razresi!: () => void, zavrni!: (e: Error) => void
  const obljuba = new Promise<void>((r, z) => { razresi = r; zavrni = z })
  return { obljuba, razresi, zavrni }
}

function vpis(dnevnik: string[], cez: Partial<OptimisticniVpis> = {}): OptimisticniVpis {
  return {
    uporabi: () => dnevnik.push('uporabi'),
    povrni: () => dnevnik.push('povrni'),
    zapisi: async () => { dnevnik.push('zapisi') },
    nadaljuj: async () => { dnevnik.push('nadaljuj') },
    obNapaki: faza => dnevnik.push(`napaka:${faza}`),
    ...cez,
  }
}

describe('vpisiOptimisticno', () => {
  test('zaslon se posodobi, preden strežnik odgovori', async () => {
    const dnevnik: string[] = []
    const streznik = rocna()
    const konec = vpisiOptimisticno(ustvariVrsto(), vpis(dnevnik, { zapisi: () => streznik.obljuba }))
    expect(dnevnik).toEqual(['uporabi'])
    streznik.razresi()
    await konec
    expect(dnevnik).toEqual(['uporabi', 'nadaljuj'])
  })

  test('neuspel zapis povrne prikaz in ne nadaljuje', async () => {
    const dnevnik: string[] = []
    await vpisiOptimisticno(ustvariVrsto(), vpis(dnevnik, {
      zapisi: async () => { throw new Error('mreža') },
    }))
    expect(dnevnik).toEqual(['uporabi', 'povrni', 'napaka:zapis'])
  })

  test('neuspelo nadaljevanje vpisa ne povrne — zapisan je', async () => {
    const dnevnik: string[] = []
    await vpisiOptimisticno(ustvariVrsto(), vpis(dnevnik, {
      nadaljuj: async () => { throw new Error('napredovanje') },
    }))
    expect(dnevnik).toEqual(['uporabi', 'zapisi', 'napaka:nadaljevanje'])
  })

  test('strežniško delo teče po vrsti, napaka enega ne zaustavi naslednjega', async () => {
    const dnevnik: string[] = []
    const vrsta = ustvariVrsto()
    const prvi = rocna()
    const a = vpisiOptimisticno(vrsta, vpis(dnevnik, { zapisi: () => prvi.obljuba }))
    const b = vpisiOptimisticno(vrsta, vpis(dnevnik, { zapisi: async () => { dnevnik.push('zapisi B') } }))
    await Promise.resolve()
    expect(dnevnik, 'B ne sme začeti, dokler A teče').not.toContain('zapisi B')
    prvi.zavrni(new Error('x'))
    await Promise.all([a, b])
    expect(dnevnik.slice(-2)).toEqual(['zapisi B', 'nadaljuj'])
  })
})

describe('CakajociVpisi', () => {
  type V = { id: string; izid: string }
  const nova = () => new CakajociVpisi<V>()

  test('čakajoči vpis prekrije prebrano vrstico, druge pusti', () => {
    const k = nova()
    const vrstice = [{ id: 'a', izid: '-' }, { id: 'b', izid: '-' }]
    expect(k.prekrij(vrstice)).toBe(vrstice)
    k.zacni('b', { izid: '13:7' }, { izid: '-' })
    expect(k.prekrij(vrstice)).toEqual([vrstice[0], { id: 'b', izid: '13:7' }])
  })

  test('neuspeh povrne prejšnje stanje, uspeh vpis sprosti', () => {
    const k = nova()
    const z = k.zacni('a', { izid: '13:7' }, { izid: '-' })
    expect(k.povrni('a', z)).toEqual({ izid: '-' })
    const y = k.zacni('a', { izid: '13:7' }, { izid: '-' })
    expect(k.potrdi('a', y, { izid: '13:7' })).toBe(true)
    expect(k.prekrij([{ id: 'a', izid: 'x' }])).toEqual([{ id: 'a', izid: 'x' }])
  })

  test('dva neuspela vpisa iste tekme: povrne na potrjeno, ne na prvi vpis', () => {
    const k = nova()
    const prvi = k.zacni('a', { izid: '13:7' }, { izid: '-' })
    const drugi = k.zacni('a', { izid: '13:8' }, { izid: '13:7' })
    expect(k.povrni('a', prvi)).toBeNull()
    expect(k.povrni('a', drugi)).toEqual({ izid: '-' })
  })

  test('prvi uspe, drugi pade: povrne na zapisani prvi vpis', () => {
    const k = nova()
    const prvi = k.zacni('a', { izid: '13:7' }, { izid: '-' })
    const drugi = k.zacni('a', { izid: '13:8' }, { izid: '13:7' })
    expect(k.potrdi('a', prvi, { izid: '13:7' })).toBe(false)
    expect(k.povrni('a', drugi)).toEqual({ izid: '13:7' })
  })
})

describe('zRokom', () => {
  test('zastali strežnik po roku vrže, vrsta pa gre naprej', async () => {
    vi.useFakeTimers()
    const dnevnik: string[] = []
    const vrsta = ustvariVrsto()
    const a = vpisiOptimisticno(vrsta, vpis(dnevnik, { zapisi: () => zRokom(new Promise<void>(() => {}), 1000, 'rok') }))
    const b = vpisiOptimisticno(vrsta, vpis(dnevnik, { zapisi: async () => { dnevnik.push('zapisi B') } }))
    await vi.advanceTimersByTimeAsync(1001)
    await Promise.all([a, b])
    vi.useRealTimers()
    expect(dnevnik).toEqual(['uporabi', 'uporabi', 'povrni', 'napaka:zapis', 'zapisi B', 'nadaljuj'])
  })

  test('pravočasen odgovor pride skozi', async () => {
    await expect(zRokom(Promise.resolve(7), 1000, 'rok')).resolves.toBe(7)
  })
})

describe('zapisiSPreverjanjem', () => {
  const pade = async () => { throw new Error('brez odgovora') }

  test('potrjen zapis ne preverja', async () => {
    const preveri = vi.fn()
    await zapisiSPreverjanjem(async () => {}, preveri)
    expect(preveri).not.toHaveBeenCalled()
  })

  test('izgubljen odgovor: vrstica vpis že nosi — velja za zapisanega', async () => {
    await expect(zapisiSPreverjanjem(pade, async () => true)).resolves.toBeUndefined()
  })

  test('vpisa ni: vrže prvotno napako', async () => {
    await expect(zapisiSPreverjanjem(pade, async () => false)).rejects.toThrow('brez odgovora')
  })

  test('tudi preverjanje pade: ne vemo', async () => {
    const p = zapisiSPreverjanjem(pade, async () => { throw new Error('offline') })
    await expect(p).rejects.toBeInstanceOf(NepreverjenZapis)
    await expect(p).rejects.toThrow('brez odgovora')
  })
})
