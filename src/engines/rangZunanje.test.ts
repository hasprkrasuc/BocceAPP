import { describe, it, expect } from 'vitest'
import { zunanjeTockeVOknu } from './rangZunanje'

describe('zunanjeTockeVOknu', () => {
  const vnosi = [
    { datum: '2025-12-12', tocke: 10 },  // dan pred oknom
    { datum: '2025-12-13', tocke: 20 },  // prvi dan okna
    { datum: '2026-06-01', tocke: 30 },  // sredina
    { datum: '2026-12-13', tocke: 40 },  // zadnji dan okna
    { datum: '2026-12-14', tocke: 50 },  // prihodnost
  ]

  it('vzame samo vnose znotraj 365-dnevnega okna (vključno z robovoma)', () => {
    const v = zunanjeTockeVOknu(vnosi, '2025-12-13', '2026-12-13')
    expect(v.map(x => x.tocke)).toEqual([20, 30, 40])
  })

  it('vnos odpade, ko okno zdrsne naprej', () => {
    const v = zunanjeTockeVOknu(vnosi, '2026-07-01', '2027-06-30')
    expect(v.map(x => x.tocke)).toEqual([40, 50])
  })

  it('prazen seznam ostane prazen', () => {
    expect(zunanjeTockeVOknu([], '2025-01-01', '2026-01-01')).toEqual([])
  })
})
