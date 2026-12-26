import { useEffect, useState } from 'react'
import { supabase } from '../../supabase'
import { RANG_CATEGORIES, RANG_CATEGORY_LABELS, razveljaviRangLestvico, type RangCategory } from '../../lib/rangLestvica'

/**
 * Ročni vpis rang točk — svetovna prvenstva, tuje lige in drugi priznani
 * nastopi zunaj domačih tekmovanj (tabela `rang_zunanje_tocke`).
 *
 * Vnos šteje na lestvici, dokler njegov sidrni datum pade v 365-dnevno
 * drseče okno; potem odpade sam (engines/rangZunanje).
 */

interface Vnos {
  id: string
  player_id: string
  category: RangCategory
  tocke: number
  opis: string
  datum: string
  igralec?: { full_name: string | null; club: string | null } | null
}

interface Kandidat { id: string; full_name: string | null; club: string | null }

export default function RangTocke() {
  const [vnosi, setVnosi] = useState<Vnos[]>([])
  const [message, setMessage] = useState('')
  const [iskanje, setIskanje] = useState('')
  const [kandidati, setKandidati] = useState<Kandidat[]>([])
  const [izbran, setIzbran] = useState<Kandidat | null>(null)
  const [category, setCategory] = useState<RangCategory>('men')
  const [tocke, setTocke] = useState('')
  const [opis, setOpis] = useState('')
  const [datum, setDatum] = useState(() => new Date().toISOString().slice(0, 10))
  const [busy, setBusy] = useState(false)

  async function load() {
    const { data, error } = await supabase
      .from('rang_zunanje_tocke')
      .select('id, player_id, category, tocke, opis, datum, igralec:users(full_name, club)')
      .order('datum', { ascending: false })
    if (error) { setMessage(`❌ ${error.message}`); return }
    setVnosi((data ?? []) as unknown as Vnos[])
  }
  useEffect(() => { load() }, [])

  // Iskanje igralca po imenu (po 2+ znakih).
  useEffect(() => {
    if (iskanje.trim().length < 2) { setKandidati([]); return }
    const t = setTimeout(async () => {
      const { data } = await supabase.from('users')
        .select('id, full_name, club')
        .ilike('full_name', `%${iskanje.trim()}%`)
        .order('full_name').limit(8)
      setKandidati((data ?? []) as Kandidat[])
    }, 250)
    return () => clearTimeout(t)
  }, [iskanje])

  async function dodaj() {
    const st = parseFloat(tocke.replace(',', '.'))
    if (!izbran) { setMessage('❌ Izberi igralca iz registra'); return }
    if (!Number.isFinite(st) || st <= 0) { setMessage('❌ Vpiši točke (pozitivno število)'); return }
    if (!opis.trim()) { setMessage('❌ Vpiši opis (npr. »Svetovno prvenstvo 2026, dvojice — 3. mesto«)'); return }
    if (!datum) { setMessage('❌ Vpiši datum'); return }
    setBusy(true); setMessage('')
    const { error } = await supabase.from('rang_zunanje_tocke').insert({
      player_id: izbran.id, category, tocke: st, opis: opis.trim(), datum,
    })
    setBusy(false)
    if (error) { setMessage(`❌ ${error.message}`); return }
    razveljaviRangLestvico()
    setMessage(`✓ Vpisano: ${izbran.full_name} +${st}`)
    setIzbran(null); setIskanje(''); setTocke(''); setOpis('')
    await load()
  }

  async function odstrani(v: Vnos) {
    if (!window.confirm(`Odstranim vnos »${v.opis}« (${v.igralec?.full_name ?? v.player_id}, +${v.tocke})?`)) return
    const { error } = await supabase.from('rang_zunanje_tocke').delete().eq('id', v.id)
    if (error) { setMessage(`❌ ${error.message}`); return }
    razveljaviRangLestvico()
    await load()
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <h1 className="text-2xl font-bold text-gray-800 mb-1">Mednarodne rang točke</h1>
      <p className="text-sm text-gray-500 mb-6">
        Ročno priznane točke za svetovna prvenstva, tuje lige in druge nastope zunaj domačih
        tekmovanj. Vnos šteje na rang lestvici, dokler je njegov datum znotraj 365-dnevnega okna.
      </p>

      {message && (
        <div className={`mb-4 px-4 py-2.5 rounded-xl text-sm border ${message.startsWith('✓')
          ? 'bg-green-50 border-green-200 text-green-700'
          : 'bg-red-50 border-red-200 text-red-700'}`}>
          {message}
        </div>
      )}

      {/* Nov vnos */}
      <div className="bg-white border border-gray-200 rounded-2xl p-5 mb-8">
        <h2 className="font-semibold text-gray-800 mb-4">Nov vnos</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="relative">
            <label className="block text-xs font-medium text-gray-500 mb-1">Igralec</label>
            {izbran ? (
              <div className="flex items-center gap-2 border border-bocce-green/40 bg-bocce-green/5 rounded-lg px-3 py-2">
                <span className="font-medium text-gray-800">{izbran.full_name}</span>
                <span className="text-xs text-gray-500">{izbran.club}</span>
                <button onClick={() => setIzbran(null)} className="ml-auto text-gray-400 hover:text-red-500">✕</button>
              </div>
            ) : (
              <>
                <input value={iskanje} onChange={e => setIskanje(e.target.value)}
                  placeholder="Išči po imenu …"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
                {kandidati.length > 0 && (
                  <div className="absolute z-10 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-56 overflow-auto">
                    {kandidati.map(k => (
                      <button key={k.id} onClick={() => { setIzbran(k); setKandidati([]) }}
                        className="w-full text-left px-3 py-2 text-sm hover:bg-bocce-green/5">
                        {k.full_name} <span className="text-xs text-gray-400">{k.club ?? '—'}</span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Lestvica</label>
            <select value={category} onChange={e => setCategory(e.target.value as RangCategory)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm">
              {RANG_CATEGORIES.map(c => <option key={c} value={c}>{RANG_CATEGORY_LABELS[c]}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Točke</label>
            <input value={tocke} onChange={e => setTocke(e.target.value)} inputMode="decimal"
              placeholder="npr. 16"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">
              Datum (sidro okna — običajno zadnji dan tekmovanja)
            </label>
            <input type="date" value={datum} onChange={e => setDatum(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-gray-500 mb-1">Opis (vidno na lestvici)</label>
            <input value={opis} onChange={e => setOpis(e.target.value)}
              placeholder="npr. Svetovno prvenstvo 2026, dvojice — 3. mesto"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          </div>
        </div>
        <button onClick={dodaj} disabled={busy}
          className="mt-4 px-4 py-2 bg-bocce-green text-white rounded-lg text-sm font-medium hover:bg-bocce-green/90 disabled:opacity-50">
          {busy ? 'Shranjujem …' : 'Vpiši točke'}
        </button>
      </div>

      {/* Obstoječi vnosi */}
      <h2 className="font-semibold text-gray-800 mb-3">Vpisani vnosi ({vnosi.length})</h2>
      <div className="space-y-2">
        {vnosi.length === 0 && <p className="text-sm text-gray-400 italic">Ni vnosov.</p>}
        {vnosi.map(v => (
          <div key={v.id} className="bg-white border border-gray-200 rounded-lg px-4 py-3 flex items-center gap-3">
            <div className="min-w-0">
              <p className="font-medium text-gray-800">
                {v.igralec?.full_name ?? v.player_id}
                <span className="ml-2 text-xs text-gray-400">{RANG_CATEGORY_LABELS[v.category]}</span>
              </p>
              <p className="text-xs text-gray-500 truncate">{v.opis} · {v.datum}</p>
            </div>
            <span className="ml-auto font-bold text-bocce-green shrink-0">+{Number(v.tocke).toFixed(2)}</span>
            <button onClick={() => odstrani(v)}
              className="text-gray-300 hover:text-red-500 shrink-0" title="Odstrani vnos">🗑</button>
          </div>
        ))}
      </div>
    </div>
  )
}
