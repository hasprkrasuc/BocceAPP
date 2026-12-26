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

/** Sveže prebrane vrstice ne smejo pobrisati vpisov, ki še čakajo na zapis. */
export function prekrijCakajoce<T extends { id: string }>(
  vrstice: T[],
  cakajoci: ReadonlyMap<string, { vpis: Partial<T> }>,
): T[] {
  if (cakajoci.size === 0) return vrstice
  return vrstice.map(v => {
    const c = cakajoci.get(v.id)
    return c ? { ...v, ...c.vpis } : v
  })
}
