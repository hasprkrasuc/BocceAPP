import LaneInput from './LaneInput'
import { teamDisplayName } from '../engines/tournament'
import { roundRobinStandings, krogiTekem } from '../engines/roundRobin'
import { sklanjaj, TEKME } from '../engines/sklanjanje'
import type { Match, TournamentRegistration, TournamentGroup } from '../types'
import type { JudgeOption } from './GroupBracket'

interface Props {
  matches: Match[]
  registrations: TournamentRegistration[]
  /** Admin, glavni sodnik tekmovanja ali sodnik skupine — vpis izida in steze. */
  canScore: boolean
  onEnterScore: (match: Match) => void
  groups?: TournamentGroup[]
  judges?: JudgeOption[]
}

/** Razlika s predznakom: +11, 0, −5. */
const zPredznakom = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')

export default function RoundRobinStandings({ matches, registrations, canScore, onEnterScore, groups = [], judges = [] }: Props) {
  const regMap: Record<string, TournamentRegistration> = {}
  for (const reg of registrations) regMap[reg.id] = reg

  // Ime sodnika po skupini (za prikaz pri vsaki tekmi na razporedu).
  const judgeByGroup: Record<string, string> = {}
  for (const g of groups) {
    const nm = judges.find(j => j.id === g.judge_id)?.full_name
    if (g.judge_id && nm) judgeByGroup[g.id] = nm
  }

  // group_team id -> registracija (iz vpetih team_a/team_b)
  const teamReg: Record<string, TournamentRegistration | undefined> = {}
  for (const m of matches) {
    if (m.team_a) teamReg[m.team_a.id] = regMap[m.team_a.registration_id]
    if (m.team_b) teamReg[m.team_b.id] = regMap[m.team_b.registration_id]
  }
  const nameOf = (teamId: string | null) => teamId ? teamDisplayName(teamReg[teamId], true) : '—'

  // Ime je zadnji kriterij razvrščanja; enako ime uporabi samodejni zapis
  // končnega vrstnega reda (lib/samodejniVrstniRed), da se ne razideta.
  const standings = roundRobinStandings(matches, id => nameOf(id))
  const vseEkipe = standings.map(s => s.teamId)
  const played = [...matches].sort((a, b) => a.match_number - b.match_number)
  const krogi = krogiTekem(played)

  if (matches.length === 0) {
    return <div className="text-center py-12 text-gray-400 italic">Žreb še ni opravljen</div>
  }

  const vrsticaTekme = (m: Match) => {
    const aWins = m.winner_id && m.winner_id === m.team_a_id
    const bWins = m.winner_id && m.winner_id === m.team_b_id
    const judgeName = m.group_id ? judgeByGroup[m.group_id] : null
    const odigrana = m.score_a != null && m.score_b != null
    return (
      <div key={m.id} className="px-4 py-2 text-sm">
        <div className="flex items-center gap-2">
          <span className="w-6 text-xs text-gray-400 text-right flex-shrink-0">{m.match_number}.</span>
          <span className={`flex-1 text-right truncate ${aWins ? 'font-semibold text-gray-900' : 'text-gray-600'}`}>{nameOf(m.team_a_id)}</span>
          <span className="font-mono text-gray-800 whitespace-nowrap px-2">
            {m.score_a ?? '–'} : {m.score_b ?? '–'}
            {m.caka && <span className="ml-1 text-amber-700 animate-pulse" title="Shranjujem">⏳</span>}
          </span>
          <span className={`flex-1 truncate ${bWins ? 'font-semibold text-gray-900' : 'text-gray-600'}`}>{nameOf(m.team_b_id)}</span>
          {canScore && (
            <button onClick={() => onEnterScore(m)}
              className="text-xs text-gray-400 hover:text-bocce-green px-1"
              title={odigrana ? 'Popravi rezultat' : 'Vpiši rezultat'}>✎</button>
          )}
        </div>
        {(canScore || m.lane_number || judgeName) && (
          <div className="flex items-center flex-wrap justify-center gap-x-2 gap-y-1 mt-1 text-xs text-gray-500">
            {canScore ? (
              <span className="flex items-center gap-1.5">
                Steza:
                <LaneInput matchId={m.id} initial={m.lane_number ?? ''} />
              </span>
            ) : m.lane_number ? (
              <span>Steza {m.lane_number}</span>
            ) : null}
            {judgeName && <span>{(canScore || m.lane_number) ? '· ' : ''}Sodnik: {judgeName}</span>}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Lestvica */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="bg-bocce-green px-4 py-3">
          <h3 className="text-white font-semibold">Lestvica</h3>
          <p className="text-green-200 text-xs">Vsak z vsakim — zmaga 2 točki, neodločen rezultat 1 točka, poraz 0 točk</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-gray-500 text-xs uppercase tracking-wide border-b border-gray-100">
                <th className="text-left font-semibold px-3 py-2 w-8">#</th>
                <th className="text-left font-semibold px-3 py-2">Igralec / ekipa</th>
                <th className="text-center font-semibold px-2 py-2" title="Odigrane">Odi</th>
                <th className="text-center font-semibold px-2 py-2" title="Zmage">Z</th>
                <th className="text-center font-semibold px-2 py-2" title="Remiji">R</th>
                <th className="text-center font-semibold px-2 py-2" title="Porazi">P</th>
                <th className="text-center font-semibold px-2 py-2" title="Doseženi : prejeti">Točke igre</th>
                <th className="text-center font-semibold px-2 py-2" title="Doseženi − prejeti">Razl.</th>
                <th className="text-center font-semibold px-3 py-2">Točke</th>
              </tr>
            </thead>
            <tbody>
              {standings.map((s, i) => (
                <tr key={s.teamId} className={`border-b border-gray-50 ${i < 3 && s.played > 0 ? 'bg-green-50/40' : ''}`}>
                  <td className="px-3 py-2 text-gray-400">{i + 1}</td>
                  <td className="px-3 py-2 font-medium text-gray-800">{nameOf(s.teamId)}</td>
                  <td className="px-2 py-2 text-center text-gray-600">{s.played}</td>
                  <td className="px-2 py-2 text-center text-gray-600">{s.wins}</td>
                  <td className="px-2 py-2 text-center text-gray-600">{s.draws}</td>
                  <td className="px-2 py-2 text-center text-gray-600">{s.losses}</td>
                  <td className="px-2 py-2 text-center text-gray-500 font-mono text-xs">{s.scoreFor}:{s.scoreAgainst}</td>
                  <td className="px-2 py-2 text-center text-gray-500 font-mono text-xs">{zPredznakom(s.difference)}</td>
                  <td className="px-3 py-2 text-center font-bold text-bocce-green">{s.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="px-4 py-2 text-xs text-gray-400 border-t border-gray-100">
          Ob enakem številu točk odločijo: medsebojne tekme, medsebojna razlika, skupna razlika.
        </p>
      </div>

      {/* Razpored in izidi */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="bg-gray-100 px-4 py-3">
          <h3 className="font-semibold text-gray-700">Razpored in izidi ({sklanjaj(played.length, TEKME)})</h3>
        </div>
        {krogi ? (
          krogi.map(k => {
            const igrajo = new Set(k.tekme.flatMap(m => [m.team_a_id, m.team_b_id]))
            const pocivajo = vseEkipe.filter(id => !igrajo.has(id))
            return (
              <div key={k.krog} className="border-b border-gray-100 last:border-b-0">
                <div className="px-4 pt-2 pb-1 flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{k.krog}. krog</span>
                  {pocivajo.length > 0 && (
                    <span className="text-xs text-gray-400 truncate">Počiva: {pocivajo.map(nameOf).join(', ')}</span>
                  )}
                </div>
                <div className="divide-y divide-gray-50">{k.tekme.map(vrsticaTekme)}</div>
              </div>
            )
          })
        ) : (
          <div className="divide-y divide-gray-50">{played.map(vrsticaTekme)}</div>
        )}
      </div>
    </div>
  )
}
