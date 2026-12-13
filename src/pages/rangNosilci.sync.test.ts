import { describe, test, expect } from 'vitest'
import urejanje from './admin/TournamentEdit.tsx?raw'
import zivZreb from './admin/ZivZreb.tsx?raw'
import lestvica from '../lib/rangLestvica.ts?raw'

/**
 * RANG TOČKE NOSILCEV — kar se iz motorja ne vidi.
 *
 * Pravila (kategorija prvenstva → rang kategorija, Mix po spolu igralca) so v
 * engines/rangNosilci.ts s testi. Tu varujemo, da jih zasloni res uporabijo.
 * Do 13. 12. 2026 je vsak zaslon imel svojo kopijo preslikave, ki je poznala
 * le moške, ženske in U18; pri Mix dvojicah, mladinkah in U14 je žreb zato
 * dobil prazno lestvico — vsi pari z nosilno vrednostjo 0 in naključni bobni,
 * brez opozorila, ki bi povedalo, da je lestvica sploh obstajala.
 */

describe('zasloni žreba', () => {
  test('nobeden nima več lastne preslikave kategorije', () => {
    expect(urejanje, 'TournamentEdit ima spet svojo kopijo toRangCat').not.toMatch(/function toRangCat\b/)
    expect(zivZreb, 'ZivZreb ima spet svojo kopijo toRangCat').not.toMatch(/function toRangCat\b/)
    // Vzorec stare preslikave, tudi pod drugim imenom.
    expect(urejanje).not.toMatch(/cat === 'men' \|\| cat === 'women'/)
    expect(zivZreb).not.toMatch(/cat === 'men' \|\| cat === 'women'/)
  })

  test('rang točke izračuna skupni motor, iz prijav (spol igralcev)', () => {
    for (const [ime, vir] of [['TournamentEdit', urejanje], ['ZivZreb', zivZreb]] as const) {
      expect(vir, `${ime} ne uporablja rangPoIgralcu`).toMatch(/rangPoIgralcu\(/)
      expect(vir, `${ime} motorju ne poda prijav (spol)`).toMatch(/spoliIgralcev\(/)
    }
  })

  test('vsa tri mesta v administraciji gredo skozi motor, tudi izločilni žreb', () => {
    // ensureRang, nosilni žreb skupin, izločilni žreb: rang točke se berejo
    // iz `byCategory` samo prek motorja, nikoli neposredno.
    expect(urejanje, 'neposredno branje byCategory[...] obide Mix')
      .not.toMatch(/byCategory\[/)
    expect((urejanje.match(/rangPoIgralcu\(/g) ?? []).length).toBeGreaterThanOrEqual(3)
  })

  test('žreb v živo opozori na delno uvrščene pare enako kot administracija', () => {
    // Pas je štel samo pare z vsoto 0; par, v katerem ima točke le en igralec
    // (pri Mix npr. brez vpisanega spola), je obstal nižje, ne da bi ga kdo opazil.
    expect(zivZreb).toMatch(/potrebujeRocnoNosilnoVrednost\(/)
    expect(zivZreb, 'pas spet šteje le pare z vsoto 0').not.toMatch(/nosilnaVrednost\(r\) === 0/)
    expect(urejanje, 'administracija ima spet svoje pravilo ⚠').toMatch(/potrebujeRocnoNosilnoVrednost\(r, rp, jePar\)/)
    expect(urejanje).not.toMatch(/slotUnranked/)
  })

  test('rang točke sledijo prijavam, niso enkratna shramba', () => {
    // Pri Mix točke izbere spol igralca. Shranjena mapa, izračunana ob prvem
    // obisku zavihka, bi novi potrjeni prijavi pustila vrednost 0.
    expect(urejanje).toMatch(/const rangByPlayer = useMemo\(/)
    expect(urejanje, 'rangByPlayer spet ni izpeljan').not.toMatch(/setRangByPlayer/)
  })
})

describe('rang lestvica', () => {
  test('uporablja isto preslikavo in isto pravilo spola', () => {
    expect(lestvica).toMatch(/from '\.\.\/engines\/rangNosilci'/)
    expect(lestvica, 'lestvica ima spet svoj switch kategorij').not.toMatch(/case 'u18_women': return/)
    expect(lestvica, 'lestvica ima spet svoje pravilo spola')
      .not.toMatch(/g === 'Ž' \? 'women'/)
    expect(lestvica).toMatch(/kategorijaPoSpolu\(/)
  })

  test('seznam kategorij je en sam', () => {
    expect(lestvica).toMatch(/RANG_CATEGORIES: RangCategory\[\] = \[\.\.\.RANG_KATEGORIJE\]/)
  })
})
