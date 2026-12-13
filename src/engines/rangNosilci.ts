/**
 * RANG TOČKE ZA NOSILNE ŽREBE
 *
 * Nosilni žreb (bobni) razvrsti pare po rang točkah igralcev. Rang lestvica je
 * razdeljena po kategorijah, prvenstvo pa ima svojo (`tournaments.category`).
 * Pot od prvega do drugega je bila do 13. 12. 2026 zapisana štirikrat (trikrat
 * v TournamentEdit, enkrat v ZivZreb) in vsakič le za tri kategorije:
 *
 *   cat === 'men' || cat === 'women' || cat === 'u18' ? cat : null
 *
 * Kdor je dobil `null`, je žrebu prinesel prazno lestvico: vsi pari so imeli
 * nosilno vrednost 0, vsi so bili označeni z ⚠ in bobni so bili naključni.
 * Tako je bilo pri DP Mix dvojice 2026 (30 parov, žreb 20. 12.), pa tudi pri
 * mladinkah (U18 ženske) in U14, čeprav rang lestvica obe pozna.
 *
 * MIX (mešane dvojice) nima ene same rang kategorije: v paru sta moški in
 * ženska. Rang lestvica točke z Mix prvenstva že zdaj pripiše po spolu igralca
 * (moški v »Moški«, ženska v »Ženske«), zato jih tudi žreb išče tam. Para ne
 * moremo razvrstiti po eni sami lestvici, ampak po vsoti obeh igralcev.
 *
 * Igralec brez vpisanega spola pri Mix nima rang točk (enako kot na lestvici,
 * kjer ga pri Mixu preskočimo); par je takrat označen z ⚠ in nosilno vrednost
 * vpiše vodja ročno.
 */

/** Vse kategorije rang lestvice; vrstni red je tudi vrstni red zavihkov. */
export const RANG_KATEGORIJE = ['men', 'women', 'u18', 'u18_women', 'u14'] as const
export type RangKategorija = (typeof RANG_KATEGORIJE)[number]

/** Ena vrstica rang lestvice — kar žreb potrebuje (`RangRow` ima več). */
export interface RangVrstica { playerId: string; rang: number }
export type RangPoKategorijah = Record<RangKategorija, RangVrstica[]>

/** Prazna lestvica: žreb brez rang točk (npr. ko je nalaganje spodletelo). */
export const PRAZEN_RANG: RangPoKategorijah = {
  men: [], women: [], u18: [], u18_women: [], u14: [],
}

/** Kategorija prvenstva ali sezone → rang kategorija; `null`, če ne sodi v nobeno. */
export function rangKategorijaPrvenstva(cat: string | null | undefined): RangKategorija | null {
  return (RANG_KATEGORIJE as readonly string[]).includes(cat ?? '') ? (cat as RangKategorija) : null
}

/**
 * Spol → rang kategorija (le Mix): `Ž` ženske, kar koli drugega moški, prazno
 * `null`. Isto pravilo uporablja rang lestvica pri pripisu točk Mix prvenstva.
 */
export function kategorijaPoSpolu(gender: string | null | undefined): 'men' | 'women' | null {
  return gender === 'Ž' ? 'women' : gender ? 'men' : null
}

/** Prijava, kolikor jo potrebujemo za spol igralcev (ustreza `TournamentRegistration`). */
export interface PrijavaSSpolom {
  player1_id: string | null
  player2_id: string | null
  player1?: { gender?: string | null } | null
  player2?: { gender?: string | null } | null
}

/** id igralca → spol, iz prijav. Gosti (brez računa) nimajo id-ja in jih ni. */
export function spoliIgralcev(prijave: readonly PrijavaSSpolom[]): Map<string, string | null | undefined> {
  const spoli = new Map<string, string | null | undefined>()
  for (const r of prijave) {
    if (r.player1_id) spoli.set(r.player1_id, r.player1?.gender)
    if (r.player2_id) spoli.set(r.player2_id, r.player2?.gender)
  }
  return spoli
}

/**
 * Ali par potrebuje ročno nosilno vrednost: nima je (`seed_points`), rang točk
 * pa nima kateri koli igralec para (pri posamezniku samo prvi). To je tudi
 * par z delnimi točkami: če ima eden 40, drugi nič, je vsota 40 in par stoji
 * prenizko, ne da bi bil kje videti prazen. Isto pravilo mora veljati v
 * administraciji in v žrebu v živo — tam so ga imeli različno (administracija
 * po igralcu, žreb v živo le pri vsoti 0), zato delno uvrščen par v živo ni bil
 * označen.
 */
export function potrebujeRocnoNosilnoVrednost(
  prijava: { seed_points?: number | null; player1_id: string | null; player2_id: string | null },
  rp: Readonly<Record<string, number>>,
  jePar: boolean,
): boolean {
  if (prijava.seed_points != null) return false
  const brezTock = (id: string | null) => !id || (rp[id] ?? 0) === 0
  return brezTock(prijava.player1_id) || (jePar && brezTock(prijava.player2_id))
}

/**
 * Rang točke igralcev za nosilni žreb prvenstva: id igralca → rang.
 *
 * - kategorija z lastno rang lestvico (moški, ženske, U18, U18 ženske, U14):
 *   cela lestvica te kategorije;
 * - `mixed`: za vsakega igralca iz `spoli` točke iz lestvice njegovega spola;
 *   igralci, ki niso v `spoli`, jih ne dobijo (zato `spoli` sestavi iz VSEH
 *   prijav, ne le potrjenih — vmes potrjena prijava bi sicer ostala brez točk);
 * - drugo: prazno, žreb ima takrat samo ročne nosilne vrednosti.
 */
export function rangPoIgralcu(
  kategorijaPrvenstva: string | null | undefined,
  poKategorijah: RangPoKategorijah,
  spoli: ReadonlyMap<string, string | null | undefined> = new Map(),
): Record<string, number> {
  const rp: Record<string, number> = {}

  if (kategorijaPrvenstva === 'mixed') {
    const poId = {
      men: new Map(poKategorijah.men.map(v => [v.playerId, v.rang] as const)),
      women: new Map(poKategorijah.women.map(v => [v.playerId, v.rang] as const)),
    }
    for (const [id, spol] of spoli) {
      const kat = kategorijaPoSpolu(spol)
      const rang = kat ? poId[kat].get(id) : undefined
      if (rang !== undefined) rp[id] = rang
    }
    return rp
  }

  const kat = rangKategorijaPrvenstva(kategorijaPrvenstva)
  if (kat) for (const v of poKategorijah[kat]) rp[v.playerId] = v.rang
  return rp
}
