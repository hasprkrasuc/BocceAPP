import { supabase } from '../supabase'
import type { Match } from '../types'

/** Po tem času velja, da odgovora na zapis ne bo. */
export const ROK_ZAPISA_MS = 15_000
/** Rok za branje, s katerim preverimo nepotrjen zapis. */
export const ROK_PREVERJANJA_MS = 8_000

export type Rezultat = Pick<Match, 'score_a' | 'score_b' | 'winner_id' | 'status'>

/** Zapiše rezultat tekme; vrže, kadar strežnik zapisa ne potrdi. */
export async function zapisiRezultat(match: Match, zapis: Rezultat): Promise<void> {
  const prekini = new AbortController()
  const rok = setTimeout(() => prekini.abort(), ROK_ZAPISA_MS)
  try {
    // Filter po parih: če se je med čakanjem par spremenil (popravek prejšnje
    // tekme), rezultat ne sme pasti na drugo dvojico.
    let q = supabase.from('matches')
      .update({ ...zapis, played_at: new Date().toISOString() }).eq('id', match.id)
    q = match.team_a_id ? q.eq('team_a_id', match.team_a_id) : q.is('team_a_id', null)
    q = match.team_b_id ? q.eq('team_b_id', match.team_b_id) : q.is('team_b_id', null)
    const { data, error } = await q.select('id').abortSignal(prekini.signal)
    if (prekini.signal.aborted) throw new Error('strežnik se ni odzval pravočasno')
    if (error) throw error
    // RLS in filter po parih zavrneta brez napake — posodobljenih vrstic ni.
    if (!data?.length) throw new Error('pari so se medtem spremenili ali nimaš pravice za vpis te tekme')
  } finally {
    clearTimeout(rok)
  }
}

/** Ali tekma na strežniku nosi ta rezultat istih dveh parov? Vrže, če tega ne more prebrati. */
export async function jeRezultatZapisan(match: Match, zapis: Rezultat): Promise<boolean> {
  const prekini = new AbortController()
  const rok = setTimeout(() => prekini.abort(), ROK_PREVERJANJA_MS)
  try {
    const { data, error } = await supabase.from('matches')
      .select('team_a_id, team_b_id, score_a, score_b, status').eq('id', match.id)
      .abortSignal(prekini.signal).single()
    if (error) throw error
    return data.status === 'completed'
      && data.score_a === zapis.score_a && data.score_b === zapis.score_b
      && data.team_a_id === match.team_a_id && data.team_b_id === match.team_b_id
  } finally {
    clearTimeout(rok)
  }
}
