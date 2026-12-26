import { expect, it } from 'vitest'
import { AMOUNTS, TARGET } from './amounts'

it('lists each rupee amount exactly once and totals ₹66,795', () => {
  expect(AMOUNTS).toHaveLength(365)
  expect(new Set(AMOUNTS).size).toBe(365)
  AMOUNTS.forEach((amount, i) => expect(amount).toBe(i + 1))
  expect(TARGET).toBe(66795)
})
