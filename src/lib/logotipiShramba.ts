import { supabase } from '../supabase'
import { koncnicaSlike, NAJVEC_LOGO, type Kandidat } from './logotipi'
import { pomanjsajSliko } from './pomanjsajSliko'

/** Velikosti datotek v mapi klubskih logotipov (pot → bajti). */
export async function velikostiLogotipov(): Promise<Map<string, number>> {
  const { data, error } = await supabase.storage.from('media').list('clubs/logos', { limit: 1000 })
  if (error) throw error
  return new Map((data ?? []).map(d => [`clubs/logos/${d.name}`, Number(d.metadata?.size ?? 0)]))
}

/**
 * Pomanjšan logotip naloži pod NOVIM imenom in klub usmeri nanj. Izvirnik v
 * shrambi ostane nedotaknjen (varnostna kopija). Vrne null, kadar se ne splača.
 */
export async function pomanjsajLogotipKluba(k: Kandidat): Promise<{ url: string; velikost: number } | null> {
  const { data: izvirnik, error } = await supabase.storage.from('media').download(k.pot)
  if (error) throw error
  const mala = await pomanjsajSliko(izvirnik, NAJVEC_LOGO)
  if (!mala) return null

  const pot = `clubs/logos/${k.id}-${Date.now()}-mala.${koncnicaSlike(mala.type)}`
  // Ime je enkratno, zato ga brskalnik lahko hrani leto dni.
  const { error: napakaNalaganja } = await supabase.storage.from('media')
    .upload(pot, mala, { contentType: mala.type, cacheControl: '31536000' })
  if (napakaNalaganja) throw napakaNalaganja
  const url = supabase.storage.from('media').getPublicUrl(pot).data.publicUrl

  // Samo če klub še kaže na isti izvirnik — vmes naložen logotip ostane.
  const { data, error: napakaKluba } = await supabase.from('clubs')
    .update({ logo_url: url }).eq('id', k.id).eq('logo_url', k.url).select('id')
  if (napakaKluba) throw napakaKluba
  if (!data?.length) throw new Error('klub ima medtem drug logotip ali nimaš pravice')
  return { url, velikost: mala.size }
}
