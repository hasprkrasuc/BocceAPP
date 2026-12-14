/**
 * ZUNANJE RANG TOČKE
 *
 * Točke, ki jih zveza igralcu prizna za nastope zunaj domačih tekmovanj
 * (npr. italijanska Serie A / Serie A2), izračunane po isti formuli kot
 * domači ligaški rang in vpisane v tabelo `rang_zunanje_tocke`.
 *
 * V lestvico štejejo po istem pravilu kot vse ostalo: samo vnosi, katerih
 * `datum` (sidro — običajno zadnja všteta tekma) pade v 365-dnevno drseče
 * okno. Starejši vnosi odpadejo sami, ko okno zdrsne naprej.
 */

export interface ZunanjaRangTocka {
  playerId: string
  /** Rang kategorija ('men', 'women', …) — ista kot pri lestvici. */
  category: string
  tocke: number
  /** Kaj točke predstavljajo (npr. »Serie A (Italija) 2025/26–2026/27«). */
  opis: string
  /** Sidrni datum vnosa (YYYY-MM-DD) — po njem se meri 365-dnevno okno. */
  datum: string
}

/** Vrne vnose, ki padejo v okno lestvice [cutoff, danes] (ISO datumi). */
export function zunanjeTockeVOknu<T extends { datum: string }>(
  vnosi: T[], cutoff: string, danes: string,
): T[] {
  return vnosi.filter(v => v.datum >= cutoff && v.datum <= danes)
}
