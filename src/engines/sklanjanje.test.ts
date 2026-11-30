import { describe, test, expect } from 'vitest'
import { sklanjaj, obliko, TEKME } from './sklanjanje'

describe('sklanjanje števil', () => {
  test.each([
    [0, '0 tekem'], [1, '1 tekma'], [2, '2 tekmi'], [3, '3 tekme'], [4, '4 tekme'],
    [5, '5 tekem'], [6, '6 tekem'], [10, '10 tekem'], [11, '11 tekem'], [12, '12 tekem'],
    [21, '21 tekem'], [101, '101 tekma'], [102, '102 tekmi'], [103, '103 tekme'],
    [111, '111 tekem'], [112, '112 tekem'],
  ])('%i → %s', (n, pricakovano) => {
    expect(sklanjaj(n, TEKME)).toBe(pricakovano)
  })

  test('pridevnik gre s samostalnikom', () => {
    const PARI = ['potrjen par', 'potrjena para', 'potrjeni pari', 'potrjenih parov'] as const
    expect([1, 2, 3, 5].map(n => obliko(n, PARI)))
      .toEqual(['potrjen par', 'potrjena para', 'potrjeni pari', 'potrjenih parov'])
  })
})
