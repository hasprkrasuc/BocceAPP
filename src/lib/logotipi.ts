/**
 * Logotipi: meje velikosti in izbira datotek za pomanjšanje (čista logika).
 *
 * Največji prikaz logotipa v aplikaciji je 96 px, naložene datoteke pa so bile
 * tudi 9 MB — vsak obiskovalec jih je prenesel v celoti.
 */

/** Najdaljša stranica shranjenega logotipa v pikah. */
export const NAJVEC_LOGO = 400
/** Manjših datotek ni vredno predelovati. */
export const PRAG_LOGO = 150_000

/** Nove mere, da daljša stranica ne presega `najvec`; slike nikoli ne poveča. */
export function merePomanjsane(sirina: number, visina: number, najvec: number): { sirina: number; visina: number } {
  const f = Math.min(1, najvec / Math.max(sirina, visina))
  return { sirina: Math.max(1, Math.round(sirina * f)), visina: Math.max(1, Math.round(visina * f)) }
}

export function koncnicaSlike(tip: string): string {
  return tip === 'image/jpeg' ? 'jpg' : tip.split('/')[1] || 'png'
}

/** Pot datoteke v vedru `media` iz javnega naslova; null, kadar ni od tam. */
export function potIzUrl(url: string): string | null {
  const m = url.match(/\/storage\/v1\/object\/public\/media\/([^?#]+)/)
  return m ? decodeURIComponent(m[1]) : null
}

export interface KlubZLogom { id: string; name: string; logo_url: string | null }
export interface Kandidat { id: string; ime: string; url: string; pot: string; velikost: number }

/** Klubi z logotipom nad pragom, največji najprej. Že pomanjšanih (-mala) ne vzame znova. */
export function kandidatiZaPomanjsanje(
  klubi: readonly KlubZLogom[],
  velikosti: ReadonlyMap<string, number>,
): Kandidat[] {
  return klubi
    .flatMap(k => {
      const url = k.logo_url
      const pot = url ? potIzUrl(url) : null
      if (!url || !pot || !pot.startsWith('clubs/logos/') || /-mala\.\w+$/.test(pot)) return []
      const velikost = velikosti.get(pot) ?? 0
      return velikost > PRAG_LOGO ? [{ id: k.id, ime: k.name, url, pot, velikost }] : []
    })
    .sort((a, b) => b.velikost - a.velikost)
}
