/**
 * Optimistični vpis: zaslon se posodobi, preden strežnik odgovori.
 *
 * - Če zapis na strežnik pade, se prikaz povrne.
 * - Če zapis uspe, pade pa šele nadaljevanje (napredovanje, vrstni red), vpis
 *   ostane — v bazi je — in javi se le opozorilo.
 * - Strežniško delo teče po vrsti, da se napredovanji dveh zaporednih vpisov ne
 *   prepleteta.
 */

export type Vrsta = <T>(delo: () => Promise<T>) => Promise<T>

export function ustvariVrsto(): Vrsta {
  let rep: Promise<unknown> = Promise.resolve()
  return <T>(delo: () => Promise<T>) => {
    const p = rep.then(() => delo())
    rep = p.catch(() => {})
    return p
  }
}

export interface OptimisticniVpis {
  /** Takojšnja sprememba prikaza. */
  uporabi: () => void
  /** Povrne prikaz na stanje pred vpisom. */
  povrni: () => void
  /** Zapis na strežnik; vrže, kadar ni zapisano. */
  zapisi: () => Promise<void>
  /** Delo, ki sledi uspešnemu zapisu. */
  nadaljuj: () => Promise<void>
  obNapaki: (faza: 'zapis' | 'nadaljevanje', e: Error) => void
}

export function vpisiOptimisticno(vrsta: Vrsta, v: OptimisticniVpis): Promise<void> {
  v.uporabi()
  return vrsta(async () => {
    try {
      await v.zapisi()
    } catch (e) {
      v.povrni()
      v.obNapaki('zapis', e as Error)
      return
    }
    try {
      await v.nadaljuj()
    } catch (e) {
      v.obNapaki('nadaljevanje', e as Error)
    }
  })
}

/** Obljuba z rokom: po `ms` zavrne s `sporocilo`; delo samo teče naprej. */
export function zRokom<T>(delo: Promise<T>, ms: number, sporocilo: string): Promise<T> {
  return new Promise<T>((razresi, zavrni) => {
    const rok = setTimeout(() => zavrni(new Error(sporocilo)), ms)
    delo.then(
      v => { clearTimeout(rok); razresi(v) },
      e => { clearTimeout(rok); zavrni(e) },
    )
  })
}

/** Zapisa ni bilo mogoče potrditi niti s ponovnim branjem. */
export class NepreverjenZapis extends Error {
  constructor(vzrok: Error) {
    super(vzrok.message)
    this.name = 'NepreverjenZapis'
  }
}

/**
 * Napaka pri zapisu še ne pomeni, da vpisa na strežniku ni: odgovor se lahko
 * izgubi ali zamudi (šibka povezava, zaklenjen telefon). Zato vrstico ob napaki
 * preberemo; če vpis že nosi, velja za zapisanega in delo teče naprej.
 *
 * @param preveri true = zapisano, false = ni; če vrže, tega ne vemo
 */
export async function zapisiSPreverjanjem(
  zapisi: () => Promise<void>,
  preveri: () => Promise<boolean>,
): Promise<void> {
  try {
    await zapisi()
  } catch (e) {
    let zapisano: boolean
    try {
      zapisano = await preveri()
    } catch {
      throw new NepreverjenZapis(e as Error)
    }
    if (!zapisano) throw e
  }
}

/**
 * Vpisi, ki še čakajo na strežnik, po id-ju vrstice. Vrstica se ob napaki
 * povrne na zadnje POTRJENO stanje — ne na prejšnji, še nepotrjen vpis.
 */
export class CakajociVpisi<T> {
  private vpisi = new Map<string, { zeton: number; vpis: Partial<T>; potrjeno: Partial<T> }>()
  private zadnji = 0

  /** Nov vpis; vrne žeton, s katerim se pozneje potrdi ali povrne. */
  zacni(id: string, vpis: Partial<T>, prej: Partial<T>): number {
    const zeton = ++this.zadnji
    this.vpisi.set(id, { zeton, vpis, potrjeno: this.vpisi.get(id)?.potrjeno ?? prej })
    return zeton
  }

  /** Uspel zapis. Vrne true, če za to vrstico ne čaka noben novejši vpis. */
  potrdi(id: string, zeton: number, zapisano: Partial<T>): boolean {
    const c = this.vpisi.get(id)
    if (!c) return true
    if (c.zeton !== zeton) { c.potrjeno = zapisano; return false }
    this.vpisi.delete(id)
    return true
  }

  /** Neuspel zapis. Vrne stanje za povrnitev ali null, kadar čaka novejši vpis. */
  povrni(id: string, zeton: number): Partial<T> | null {
    const c = this.vpisi.get(id)
    if (!c || c.zeton !== zeton) return null
    this.vpisi.delete(id)
    return c.potrjeno
  }

  get kajCaka(): boolean {
    return this.vpisi.size > 0
  }

  /** Sveže prebrane vrstice ne smejo pobrisati vpisov, ki še čakajo. */
  prekrij<V extends T & { id: string }>(vrstice: V[]): V[] {
    if (this.vpisi.size === 0) return vrstice
    return vrstice.map(v => {
      const c = this.vpisi.get(v.id)
      return c ? { ...v, ...c.vpis } : v
    })
  }
}
