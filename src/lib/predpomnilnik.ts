/**
 * Kratkotrajen predpomnilnik za drage izračune, ki se redko spremenijo.
 *
 * Hkratni klici delijo isti zahtevek (en sam let), rezultat pa velja `ttlMs`
 * milisekund. Napak ne hranimo: po padlem nalaganju naslednji klic poskusi znova.
 * Živi samo v pomnilniku zavihka — po osvežitvi strani se naloži znova.
 */

export interface Predpomnjeno<T> {
  dobi: () => Promise<T>
  razveljavi: () => void
}

export function predpomni<T>(ttlMs: number, nalozi: () => Promise<T>): Predpomnjeno<T> {
  let vnos: { ob: number; obljuba: Promise<T> } | null = null

  return {
    dobi: () => {
      if (vnos && Date.now() - vnos.ob < ttlMs) return vnos.obljuba
      const nov = { ob: Date.now(), obljuba: nalozi() }
      vnos = nov
      nov.obljuba.catch(() => { if (vnos === nov) vnos = null })
      return nov.obljuba
    },
    razveljavi: () => { vnos = null },
  }
}
