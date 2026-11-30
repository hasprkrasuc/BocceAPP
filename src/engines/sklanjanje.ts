/**
 * Slovensko število ob samostalniku: 1 tekma, 2 tekmi, 3 tekme, 5 tekem.
 *
 * Oblika je odvisna od zadnjih dveh števk — 101 gre z ednino, 102 z
 * dvojino, 103 in 104 z množino, 111 in 112 pa z rodilnikom množine
 * (»111 tekem«), ker se končata na 11 oziroma 12.
 *
 * Nastalo ob sistemu vsak z vsakim (30. 11. 2026), kjer je vmesnik
 * izpisoval »3 tekem« in »4 potrjenih parov«.
 */
export type Oblike = readonly [ednina: string, dvojina: string, mnozina34: string, mnozina: string]

export function obliko(n: number, oblike: Oblike): string {
  const r = Math.abs(Math.trunc(n)) % 100
  if (r === 1) return oblike[0]
  if (r === 2) return oblike[1]
  if (r === 3 || r === 4) return oblike[2]
  return oblike[3]
}

/** Število z obliko samostalnika: `sklanjaj(3, TEKME)` → »3 tekme«. */
export function sklanjaj(n: number, oblike: Oblike): string {
  return `${n} ${obliko(n, oblike)}`
}

export const TEKME: Oblike = ['tekma', 'tekmi', 'tekme', 'tekem']
