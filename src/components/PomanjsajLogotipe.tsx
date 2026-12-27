import { useEffect, useState } from 'react'
import { kandidatiZaPomanjsanje, NAJVEC_LOGO, type Kandidat, type KlubZLogom } from '../lib/logotipi'
import { velikostiLogotipov, pomanjsajLogotipKluba } from '../lib/logotipiShramba'

const velikost = (b: number) => b >= 1_048_576 ? `${(b / 1_048_576).toFixed(1)} MB` : `${Math.round(b / 1024)} kB`

interface Vrstica {
  id: string
  ime: string
  prej: string
  prejVelikost: number
  potem?: string
  potemVelikost?: number
  opomba?: string
}

/**
 * Enkratno vzdrževanje: prevelike logotipe klubov pomanjša brskalnik skrbnika
 * (le ta sme pisati v shrambo). Ko ni več česa pomanjšati, se plošča skrije.
 */
export default function PomanjsajLogotipe({ klubi, onKonec }: { klubi: KlubZLogom[]; onKonec: () => void }) {
  const [velikosti, setVelikosti] = useState<Map<string, number> | null>(null)
  const [napaka, setNapaka] = useState('')
  const [tek, setTek] = useState<{ n: number; od: number } | null>(null)
  const [opravljeno, setOpravljeno] = useState<Vrstica[]>([])

  useEffect(() => {
    velikostiLogotipov().then(setVelikosti).catch(e => setNapaka((e as Error).message))
  }, [])

  const vTeku = tek !== null
  useEffect(() => {
    if (!vTeku) return
    const opozori = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', opozori)
    return () => window.removeEventListener('beforeunload', opozori)
  }, [vTeku])

  const kandidati = velikosti ? kandidatiZaPomanjsanje(klubi, velikosti) : []
  if (!napaka && kandidati.length === 0 && opravljeno.length === 0) return null

  async function obdelaj(seznam: Kandidat[]) {
    for (const [i, k] of seznam.entries()) {
      setTek({ n: i + 1, od: seznam.length })
      const v: Vrstica = { id: k.id, ime: k.ime, prej: k.url, prejVelikost: k.velikost }
      try {
        const r = await pomanjsajLogotipKluba(k)
        if (r) { v.potem = r.url; v.potemVelikost = r.velikost }
        else v.opomba = 'pomanjšanje ne prinese nič — puščeno'
      } catch (e) {
        v.opomba = `ni uspelo: ${(e as Error).message}`
      }
      setOpravljeno(prej => [v, ...prej.filter(x => x.id !== v.id)])
    }
    setTek(null)
    onKonec()
  }

  const skupaj = kandidati.reduce((s, k) => s + k.velikost, 0)
  const gumb = 'px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-50'

  return (
    <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 mb-6">
      <h2 className="font-semibold text-gray-800">Preveliki logotipi</h2>
      {kandidati.length > 0 ? (
        <p className="text-sm text-gray-600 mt-1">
          Klubov z logotipom, večjim od 150 kB: {kandidati.length} (skupaj {velikost(skupaj)}). Gumb jih pomanjša na
          največ {NAJVEC_LOGO} px. Izvirne datoteke ostanejo shranjene.
        </p>
      ) : (
        <p className="text-sm text-gray-600 mt-1">Vsi logotipi so pomanjšani.</p>
      )}
      {napaka && <p className="text-sm text-red-600 mt-2">Seznama datotek ni bilo mogoče prebrati: {napaka}</p>}

      {kandidati.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-3">
          <button onClick={() => obdelaj(kandidati.slice(0, 1))} disabled={vTeku}
            className={`${gumb} border border-bocce-green text-bocce-green bg-white`}>
            Pomanjšaj enega za preizkus
          </button>
          <button onClick={() => obdelaj(kandidati)} disabled={vTeku}
            className={`${gumb} bg-bocce-green text-white`}>
            Pomanjšaj vse ({kandidati.length})
          </button>
        </div>
      )}
      {tek && <p role="status" className="text-sm text-amber-800 mt-2">Obdelujem {tek.n} od {tek.od} — strani ne zapiraj.</p>}

      {opravljeno.length > 0 && (
        <ul className="mt-3 space-y-2 max-h-80 overflow-y-auto">
          {opravljeno.map(v => (
            <li key={v.id} className="flex items-center gap-3 bg-white border border-gray-200 rounded-lg p-2 text-sm">
              <img loading="lazy" src={v.prej} alt="prej" className="w-14 h-14 object-contain shrink-0" />
              <span className="text-gray-400">→</span>
              {v.potem
                ? <img src={v.potem} alt="potem" className="w-14 h-14 object-contain shrink-0" />
                : <span className="w-14 text-center text-gray-300 shrink-0">—</span>}
              <span className="min-w-0">
                <span className="block text-gray-800 truncate">{v.ime}</span>
                <span className={v.opomba ? 'text-red-600' : 'text-gray-500'}>
                  {v.opomba ?? `${velikost(v.prejVelikost)} → ${velikost(v.potemVelikost ?? 0)}`}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
