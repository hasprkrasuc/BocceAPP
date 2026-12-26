import { describe, test, expect, vi, afterEach } from 'vitest'
import { predpomni } from './predpomnilnik'

afterEach(() => vi.useRealTimers())

describe('predpomni', () => {
  test('hkratni klici sprožijo en sam zahtevek', async () => {
    const nalozi = vi.fn(async () => 1)
    const p = predpomni(1000, nalozi)
    const [a, b] = await Promise.all([p.dobi(), p.dobi()])
    expect([a, b]).toEqual([1, 1])
    expect(nalozi).toHaveBeenCalledTimes(1)
  })

  test('po preteku roka naloži znova', async () => {
    vi.useFakeTimers()
    let st = 0
    const p = predpomni(1000, async () => ++st)
    expect(await p.dobi()).toBe(1)
    vi.advanceTimersByTime(999)
    expect(await p.dobi()).toBe(1)
    vi.advanceTimersByTime(2)
    expect(await p.dobi()).toBe(2)
  })

  test('razveljavitev prisili novo nalaganje', async () => {
    let st = 0
    const p = predpomni(60_000, async () => ++st)
    expect(await p.dobi()).toBe(1)
    p.razveljavi()
    expect(await p.dobi()).toBe(2)
  })

  test('napake ne ostanejo v predpomnilniku', async () => {
    let prvic = true
    const p = predpomni(60_000, async () => {
      if (prvic) { prvic = false; throw new Error('mreža') }
      return 'ok'
    })
    await expect(p.dobi()).rejects.toThrow('mreža')
    expect(await p.dobi()).toBe('ok')
  })
})
