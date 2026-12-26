import { describe, test, expect } from 'vitest'
import { ustvariVrsto, vpisiOptimisticno, prekrijCakajoce, type OptimisticniVpis } from './optimisticniVpis'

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

describe('prekrijCakajoce', () => {
  test('čakajoči vpis prekrije prebrano vrstico, druge pusti', () => {
    const vrstice = [{ id: 'a', status: 'pending', n: 1 }, { id: 'b', status: 'pending', n: 2 }]
    expect(prekrijCakajoce(vrstice, new Map([['b', { vpis: { status: 'completed' } }]])))
      .toEqual([vrstice[0], { id: 'b', status: 'completed', n: 2 }])
  })

  test('brez čakajočih vrne isti seznam', () => {
    const vrstice = [{ id: 'a' }]
    expect(prekrijCakajoce(vrstice, new Map())).toBe(vrstice)
  })
})
