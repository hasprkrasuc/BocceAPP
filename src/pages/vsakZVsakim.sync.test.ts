import { describe, test, expect } from 'vitest'
import stran from './Tournament.tsx?raw'
import ustvarjanje from './admin/TournamentAdmin.tsx?raw'
import urejanje from './admin/TournamentEdit.tsx?raw'
import lestvica from '../components/RoundRobinStandings.tsx?raw'
import vrstniRed from '../lib/samodejniVrstniRed.ts?raw'

/**
 * VSAK Z VSAKIM — kar se iz motorja ne vidi.
 *
 * Pravila (lestvica, razpored, končni vrstni red) so v engines/roundRobin.ts
 * s testi. Tu varujemo, da jih strani res uporabijo. Vsako od teh mest bi ob
 * opustitvi dalo tiho napačen izid, ne zloma: prepisane nasprotnike v
 * razporedu, lestvico brez medsebojnih tekem, prvenstvo brez točk za rang.
 */

describe('javna stran', () => {
  test('vpis izida pri vsak z vsakim NE sproži napredovanja skupine', () => {
    // propagateGroup vpisuje zmagovalce v »odvisne« tekme po GROUP_TEMPLATES
    // glede na številko tekme. Pri vsak z vsakim bi s tem prepisal pare v
    // razporedu (do 30. 11. 2026 se to ni pokazalo samo zato, ker sta bili
    // obe takšni prvenstvi vneseni naravnost v bazo).
    const telo = stran.slice(
      stran.indexOf('async function handleSaveScore'),
      stran.indexOf('async function propagateGroup'),
    )
    expect(telo.length, 'handleSaveScore ni bilo mogoče najti').toBeGreaterThan(0)
    expect(telo).toMatch(/format !== 'round_robin'\)\s*await propagateGroup\(/)
  })

  test('remi je dovoljen samo pri vsak z vsakim in nima zmagovalca', () => {
    // Kot v državni ligi je remi 1 točka. Drugod (skupine, izločilni boji)
    // tekma potrebuje zmagovalca za napredovanje.
    expect(stran).toMatch(/dovoliRemi=\{tournament\.format === 'round_robin'\}/)
    expect(stran).toMatch(/const winnerId = scoreA === scoreB \? null :/)
  })

  test('izide vpisuje tudi vodja tekmovanja, ne le admin', () => {
    expect(stran).toMatch(/canScore=\{smeVpisovatiVsakZVsakim\}/)
    expect(stran).toMatch(/const smeVpisovatiVsakZVsakim = smeVpisovatiIzbijanje/)
  })

  test('lestvica razvrsti po imenu, ki ga vidi obiskovalec', () => {
    expect(lestvica).toMatch(/roundRobinStandings\(matches, id => nameOf\(id\)\)/)
  })
})

describe('admin', () => {
  test('format je mogoče izbrati ob ustvarjanju', () => {
    expect(ustvarjanje).toMatch(/<option value="round_robin">/)
  })

  test('urejanje ima svoj žreb in ne pade v žreb skupin', () => {
    expect(urejanje).toMatch(/tournament\.format === 'round_robin'\s*\?\s*\[/)
    expect(urejanje).toMatch(/tab === 'draw' && tournament\.format === 'round_robin'/)
    expect(urejanje, 'žreb skupin bi ustvaril tekme po predlogah 3/4/5')
      .toMatch(/tab === 'draw' && tournament\.format !== 'knockout' && tournament\.format !== 'round_robin'/)
  })

  test('žreb uporabi motor in preveri, da je stari razpored res izbrisan', () => {
    const telo = urejanje.slice(
      urejanje.indexOf('async function handleDrawVsakZVsakim'),
      urejanje.indexOf('async function handleKnockoutDraw'),
    )
    expect(telo.length, 'handleDrawVsakZVsakim ni bilo mogoče najti').toBeGreaterThan(0)
    expect(telo).toMatch(/preveriSteviloEkip\(/)
    expect(telo).toMatch(/razporedVsakZVsakim\(/)
    // RLS zavrne brisanje brez napake — brez .select bi nova skupina nastala poleg stare.
    expect(telo).toMatch(/\.delete\(\)\.eq\('tournament_id', id\)\.select\('id'\)/)
    expect(telo, 'stari končni vrstni red mora po ponovnem žrebu izginiti').toMatch(/final_rank: null/)
  })

  test('o obstoječem žrebu odloča baza, ne stanje zaslona', () => {
    // Po delni napaki ali vzporednem žrebu (admin in glavni sodnik) bi
    // zastarelo `groups` ustvarilo drugo skupino poleg obstoječe.
    const telo = urejanje.slice(
      urejanje.indexOf('async function handleDrawVsakZVsakim'),
      urejanje.indexOf('async function handleKnockoutDraw'),
    )
    expect(telo).toMatch(/from\('tournament_groups'\)\.select\('id'\)\.eq\('tournament_id', id\)/)
    expect(telo, 'odločitev ne sme sloneti na lokalnem stanju').not.toMatch(/groups\.length/)
    expect(telo, 'brisanje mora zajeti vse obstoječe skupine').toMatch(/length < stObstojecih/)
    // Po napaki se zaslon uskladi z bazo.
    expect(telo.slice(telo.indexOf('} catch (err) {'))).toMatch(/await load\(\)/)
  })
})

describe('končni vrstni red', () => {
  test('se po zadnji tekmi zapiše tudi pri vsak z vsakim', () => {
    expect(vrstniRed).toMatch(/format === 'round_robin'\)\s*\{\s*await zapisiVsakZVsakim/)
    expect(vrstniRed).toMatch(/koncniVrstniRedVsakZVsakim\(/)
  })

  test('zadnji kriterij je isto ime kot na javni lestvici', () => {
    expect(vrstniRed).toMatch(/teamDisplayName\(poId\.get\(id\)\?\.registration, true\)/)
    expect(lestvica).toMatch(/teamDisplayName\(teamReg\[teamId\], true\)/)
  })
})

/**
 * ROČNI VNOS ŽREBNIH ŠTEVILK (žreb z listki).
 *
 * Na prvenstvih se žreba na kraju samem. Če aplikacija številke dodeli
 * naključno, se njen razpored ne ujema z izžrebanim — pari bi po aplikaciji
 * igrali drugače kot na igrišču.
 */
describe('ročni vnos žrebnih številk', () => {
  const telo = urejanje.slice(
    urejanje.indexOf('async function handleDrawVsakZVsakim'),
    urejanje.indexOf('async function handleKnockoutDraw'),
  )

  test('številke preveri motor, preden se kar koli pobriše', () => {
    const preveri = telo.indexOf('preveriRocniZreb(')
    expect(preveri, 'ročne številke se ne preverijo').toBeGreaterThan(0)
    expect(preveri, 'preverba mora biti pred brisanjem starega žreba').toBeLessThan(telo.indexOf('.delete()'))
  })

  test('vrstni red ekip sledi vpisanim številkam, ne naključju', () => {
    expect(telo).toMatch(/if \(rocno\) \{\s*vrstni\.sort\(/)
  })

  test('obrazec kaže trenutni žreb, ne prejšnjega', () => {
    // Predizpolnitev samo ob prvem preklopu (prazno stanje) je po novem
    // naključnem žrebu kazala stare številke.
    expect(urejanje).toMatch(/if \(nacin === 'rocno' && rrNacin !== 'rocno'\)/)
    expect(urejanje).not.toMatch(/Object\.keys\(rrStevilke\)\.length === 0/)
    expect(telo, 'po uspešnem žrebu se obrazec uskladi s shranjenimi številkami')
      .toMatch(/setRrStevilke\(Object\.fromEntries\(vrstni\.map/)
  })

  test('gumb ne poda dogodka klika namesto številk', () => {
    // onClick={handleDrawVsakZVsakim} bi kot `rocno` podal MouseEvent in
    // naključni žreb bi se obnašal kot (neveljaven) ročni vnos.
    expect(urejanje).not.toMatch(/onClick=\{handleDrawVsakZVsakim\}/)
    expect(urejanje).toMatch(/onClick=\{\(\) => rrNacin === 'rocno'/)
  })
})
